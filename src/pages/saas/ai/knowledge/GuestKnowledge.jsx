import AiSelect from "../AiSelect";
import { useConfirmAction } from "../useConfirmAction";
import { useState } from "react";
import { FiBookOpen, FiLayers, FiMessageCircle, FiRefreshCw } from "react-icons/fi";
import { useGuestSourceQuery, useChangeGuestSourceMutation } from "./knowledgeApi";
import Documents from "./Documents";
import Questions from "./Questions";
import "./knowledge.css";

const sources = [
  { label: "Booking catalog", path: "", icon: <FiLayers/> },
  { label: "Location knowledge", path: "/documents", icon: <FiBookOpen/> },
  { label: "Guided questions", path: "/guided-questions", icon: <FiMessageCircle/> },
];

export default function GuestKnowledge({ scope, dirty, onDirty, onBusy }) {
  const ask = useConfirmAction();
  const [source, setSource] = useState(sources[0]);
  const [notice, notify] = useState(null);
  const [revision, reload] = useState(0);
  const { organizationId, locationId } = scope;
  const args = { organizationId, locationId, path: source.path };
  const query = useGuestSourceQuery(args, { refetchOnMountOrArgChange: true });
  const [change, { isLoading }] = useChangeGuestSourceMutation();
  const busy = isLoading || query.isFetching;
  async function switchTo(next) {
    if (busy || (dirty && !await ask("Discard unsaved edits at " + scope.name + "?"))) return;
    onDirty(false);
    notify(null);
    setSource(next);
    reload(n => n + 1);
    if (next === source) query.refetch();
  }
  async function run(action, body, { method = "POST", preview = false, confirm, message } = {}) {
    if (busy || (confirm && !await ask(confirm + " at " + scope.name + " (#" + locationId + ")?", "Continue", "Cancel"))) return;
    notify(null);
    onBusy(true);
    try {
      const result = await change({ ...args, path: source.path + action, body, method }).unwrap();
      if (preview) return result.data;
      onDirty(false);
      const warning = result.data?.refresh?.synced === false || result.data?.cacheRefreshed === false;
      notify({ warning, text: warning ? "Saved, but live answers may be outdated. Open Booking catalog and select Revalidate catalog." :
        result.data?.auditRecorded === false ? "Published, but the audit entry failed." : message || result.message || "Saved." });
      reload(n => n + 1);
      await query.refetch();
      return result.data;
    } catch (error) {
      notify({ warning: true, text: (error?.data?.message === "Invalid URL" && action === "/enable" ? "The booking portal connection needs configuration. Contact your administrator." : error?.data?.message) || "The operation could not be confirmed. Refresh to check the saved version." });
    } finally { onBusy(false); }
  }
  const state = query.currentData;
  const Panel = source.path === "" ? Catalog : source.path === "/documents" ? Documents : Questions;
  return <section className="ai-box knowledge">
    <header className="ai-title"><div><h3>Guest AI knowledge</h3><p>Choose what Guest AI can share at <strong>{scope.name}</strong>.</p></div>
      <button type="button" disabled={busy} onClick={() => switchTo(source)}><FiRefreshCw/> Refresh</button>
    </header>
    <nav className="kb-sources" aria-label="Guest knowledge sources">{sources.map(s =>
      <button type="button" key={s.label} aria-pressed={s === source} disabled={busy}
        onClick={() => s !== source && switchTo(s)}>{s.icon}{s.label}</button>)}</nav>
    {notice && <p className="knowledge-note" role={notice.warning ? "alert" : "status"}>{notice.text}</p>}
    {query.isError ? <p role="alert">{query.error?.data?.message || "Knowledge could not be loaded. Refresh to retry."}</p>
      : !state || (busy && !dirty && !isLoading) ? <p role="status">Loading {source.label.toLowerCase()}…</p>
      : <fieldset disabled={busy} key={source.path + revision}><Panel state={state} run={run} onDirty={onDirty} dirty={dirty}/></fieldset>}
    {isLoading && <p role="status">Working on {scope.name}…</p>}
  </section>;
}

function Catalog({ state, run }) {
  const { locationStatus = {}, catalogPortals = [], portals = [], service } = state;
  const report = locationStatus.validation;
  const [selected, choose] = useState(String(catalogPortals.find(p => p.checkoutId === state.selectedCheckoutId)?.checkoutId || catalogPortals[0]?.checkoutId || ""));
  return <div className="knowledge-stack">
    <div className="kb-catalog"><div><h4>Booking catalog</h4><strong className="uq-pill" data-ok={locationStatus.enabled}>{locationStatus.enabled ? "Active" : locationStatus.state?.replaceAll("_", " ") || "Inactive"}</strong>
      </div><small>{locationStatus.lastValidatedAt ? "Validated " + new Date(locationStatus.lastValidatedAt).toLocaleString() : "No validation recorded"}</small></div>
    {service?.available === false && <p role="alert">{service.message || "Catalog service unavailable."}</p>}
    {catalogPortals.length ? <label>Primary booking portal<AiSelect aria-label="Primary booking portal" value={selected} onChange={e => choose(e.target.value)}>
      {catalogPortals.map(p => <option key={p.checkoutId} value={p.checkoutId}>{p.name} · {p.slug}</option>)}</AiSelect></label>
      : <p className="kb-empty">Publish and include a booking portal before activation. Documents and questions can still be drafted.</p>}
    {portals.length > 0 && <section className="kb-portals"><h4>Booking portals ({portals.length})</h4>
    {portals.map(p => <div className="ai-title" key={p.checkoutId}><span>{p.name}</span><small>{p.status} · {catalogPortals.some(i => i.checkoutId === p.checkoutId) ? "Included" : "Excluded"}</small></div>)}
    </section>}
    {report && <details><summary>Validation report · {report.passed ? "Passed" : "Review required"}</summary>
      <p>{report.evaluation?.totalCases ?? "—"} checks · {report.knowledgeIndex?.chunkCount ?? "—"} indexed passages</p>
      <small>{locationStatus.catalogVersion}</small>
      {[...(report.errors || []), ...(report.warnings || []), ...(report.exclusions || []), ...(report.evaluation?.failedCases || [])].map((item,i) =>
        <p key={i}>{item.message || item.error || item.reason || item.code || String(item)}</p>)}</details>}
    <div className="knowledge-actions kb-footer">
      <button className="primary" disabled={!selected} onClick={() => run("/enable", { checkoutId: Number(selected) }, { confirm: "Validate and activate all included portals", message: "Catalog validated and activated." })}>{locationStatus.enabled ? "Revalidate catalog" : "Validate and activate"}</button>
      {(locationStatus.enabled || locationStatus.state === "inconsistent") && <button onClick={() => run("/disable", {}, { confirm: "Deactivate Guest AI", message: "Guest AI deactivated." })}>Deactivate</button>}
    </div>
  </div>;
}
