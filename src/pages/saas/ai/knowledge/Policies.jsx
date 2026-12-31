import AiSelect from "../AiSelect";
import { useConfirmAction } from "../useConfirmAction";
import { useState } from "react";
import { usePolicyRulesQuery, usePublishRuleMutation } from "./knowledgeApi";

const labels = { cancellation: "Cancellation & refunds", waiver: "Waivers", socks: "Socks",
  food: "Food & drinks", late: "Late arrivals", accessibility: "Accessibility",
  supervision: "Supervision", safety: "Safety" };
const topics = Object.entries(labels).map(([value, label]) => ({ value, label }));
const audiences = [
  { value: "public", label: "Public · Guest & Movira AI" },
  { value: "staff", label: "Internal · Movira AI only" },
];
const status = { organization: "Inherited", location: "Location rule", conflict: "Review required", missing: "No rule" };

export default function Policies({scope, busy, dirty, onDirty, onBusy}) {
  const ask = useConfirmAction();
  const {organizationId, locationId} = scope;
  const args = {organizationId, locationId};
  const query = usePolicyRulesQuery(args, {refetchOnMountOrArgChange:true});
  const [publish] = usePublishRuleMutation();
  const [topic, select] = useState("cancellation");
  const [audience, setAudience] = useState("public");
  const [draft, edit] = useState(null);
  const [message, notify] = useState("");
  const rules = query.currentData?.rules || [];
  const rule = rules.find(r=>r.topic===topic && r.audience===audience);
  const conflicts = rules.filter(r=>r.state==="conflict");
  const disabled = busy || dirty || query.isFetching;
  function start(level) {
    edit({level, topic, audience, version:rule.version, body:rule[level]?.body || ""});
    notify(""); onDirty(true);
  }
  function cancel() { edit(null); onDirty(false); notify(""); }
  async function save(remove) {
    const body = remove ? null : draft.body.trim();
    const target = draft.level==="organization" ? "every location in organization #"+organizationId : scope.name+" (#"+locationId+")";
    if (!await ask((remove ? "Withdraw" : "Publish")+" this "+audience+" policy for "+target+"? Changes take effect immediately.", remove ? "Withdraw policy" : "Publish policy", "Cancel")) return;
    onBusy(true);
    try {
      await publish({...args,body:{...draft,body}}).unwrap();
      cancel();
      await query.refetch();
      notify(remove ? "Policy withdrawn." : "Policy published.");
    } catch(e) { notify(e.data?.message || "Save failed. Reload before retrying."); }
    finally { onBusy(false); }
  }
  return <section className="ai-box space-y-4 text-sm">
    <div className="ai-title"><div><h3>Policy inheritance</h3>
      <p>Organization #{organizationId} · {scope.name} #{locationId}</p></div>
      <button className="a-btn a-btn--ghost" disabled={disabled} onClick={()=>{notify("");query.refetch();}}>Refresh policies</button>
    </div>
    {query.isError ? <p role="alert">Policies unavailable. Check the selected location and service.</p> :
      !rule ? <p>Loading policies…</p> : <>
      {!!conflicts.length && <div role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">Review required · {conflicts.map(r=>labels[r.topic]+" ("+r.audience+")").join(", ")}</div>}
      <div className="ai-policy-filters ac-grid ac-fields">
        <div className="ai-policy-filter">
          <span>Policy topic</span>
          <AiSelect aria-label="Policy topic" options={topics} value={topic}
            disabled={disabled}
            onChange={e => { select(e.target.value); notify(""); }} />
        </div>
        <div className="ai-policy-filter">
          <span>Audience</span>
          <AiSelect aria-label="Audience" options={audiences} value={audience}
            disabled={disabled}
            onChange={e => { setAudience(e.target.value); notify(""); }} />
        </div>
      </div>
      <div className="ac-grid kb-policy-grid">{["organization","location"].map(level=>
        <div className="ai-policy-card rounded-xl border p-4" key={level}>
          <strong>{level==="organization" ? "Organization default" : "Location override"}</strong>
          <p className="whitespace-pre-wrap break-words">{rule[level]?.body || (level==="organization" ? "No default published for this topic." : "No local override. The organization default applies when available.")}</p>
          {rule[level]?.body && <small className="block">Revision {rule[level].revision} · {new Date(rule[level].created_at).toLocaleString()}</small>}
          <button className="a-btn a-btn--ghost" disabled={disabled} onClick={()=>start(level)}>Edit {level} policy</button>
        </div>)}</div>
      <div className="ai-effective" data-conflict={rule.state==="conflict"}><strong>Effective policy · {status[rule.state]}</strong>
        <p className="whitespace-pre-wrap break-words">{rule.state==="conflict" ? "Answers are paused for this topic. Review the new default, then republish or withdraw the override." : rule.body ||
          (audience==="staff" ? "Movira AI uses the applicable public policy." : "Existing location sources apply.")}</p></div>
      {draft && <div className="space-y-3 kb-preview"><label>Approved {draft.level} wording
        <textarea className="block w-full rounded-lg border p-3" rows={4} maxLength={1000}
          value={draft.body} disabled={busy} onChange={e=>edit({...draft,body:e.target.value})}/></label>
        <p>{draft.level==="organization" ? "A change affects all locations. Existing overrides must be reviewed." :
          "This replaces the entire default for this topic and audience at this location."}</p>
        <div className="flex flex-wrap gap-2">
          <button className="a-btn a-btn--primary" disabled={busy || !draft.body.trim() || (draft.body.trim()===rule[draft.level]?.body && !(draft.level==="location" && rule.state==="conflict"))} onClick={()=>save(false)}>Publish policy</button>
          {rule[draft.level]?.body && <button className="a-btn a-btn--ghost" disabled={busy} onClick={()=>save(true)}>Withdraw policy</button>}
          <button className="a-btn a-btn--ghost" disabled={busy} onClick={cancel}>Cancel</button>
        </div>
      </div>}
    </>}
    {message && <p role="status">{message}</p>}
  </section>;
}
