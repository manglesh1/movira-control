import { ActivityList, Sections } from "./ActivityList";
import { column, timestamp } from "./historyColumns";
import { useConfirmAction } from "./useConfirmAction";
import AiSelect from "./AiSelect";
import { useState } from "react";
import { useGetAiAccessQuery, useUpdateAiAccessMutation } from "../../../features/saas/moviraControlApi";
import "./access.css";

const labels = {image:"Image Generation AI",formatting:"Content Formatting AI",guest:"Guest AI",staff:"Movira AI",calendar:"Calendar AI",crm:"CRM Marketing AI",scheduling:"Scheduling AI"};
const operationLabels = {
  "staff.workflow.read": "Read-only report workflows (requires staff.execute)",
  "execute:staff_scheduling.roster_preview": "Roster previews and local wording rules",
  "execute:staff_scheduling.generate_draft": "Draft generation and live LLM wording suggestions (suggestions also require roster previews)",
  "staff_scheduling.generate_draft": "Record scheduling draft usage",
};
const securityLabels = {injection:"Instruction blocked",secret:"Sensitive content blocked",redaction:"Personal data masked",scope:"Scope mismatch"};
const stages = {input:"Request",output:"Response",document:"Document"};

function SecurityMonitor({rows, refresh, busy}) {
  const count = kind => rows?.reduce((sum, row) => sum + (row.category === kind ? Number(row.count) : 0), 0);
  return <section className="ai-box">
    <div className="ai-title">
      <h3>Security monitor · Last 24 hours</h3>
      <button type="button" className="a-btn a-btn--ghost" onClick={refresh} disabled={busy}>Refresh security</button>
    </div>
    {!Array.isArray(rows) ? <p role="alert">Security monitoring unavailable.</p> : <>
      <div className="ai-security-counts">
        {Object.entries(securityLabels).map(([key,label]) => <div key={key}>
          <small>{label}</small><strong>{count(key).toLocaleString()}</strong>
        </div>)}
      </div>
      {rows.length ? <div className="ai-security-table"><table>
        <thead><tr><th>Agent</th><th>Event</th><th>Stage</th><th>Count</th><th>Latest</th></tr></thead>
        <tbody>{rows.map(row => <tr key={[row.agent,row.category,row.stage].join("-")}>
          <td>{labels[row.agent]}</td><td>{securityLabels[row.category]}</td><td>{stages[row.stage]}</td>
          <td>{row.count}</td><td>{timestamp.render({created_at:row.latest})}</td>
        </tr>)}</tbody>
      </table></div> : <p>No security events recorded for this location in the last 24 hours.</p>}
      <small>Repeated detections in the same operation and stage count once. No message text is stored in these events.</small>
    </>}
  </section>;
}

function Operations({options,value,set}) {
  return <div className="ai-grants">{options.map(op => <label key={op} title={op}>
    <input type="checkbox" checked={value.includes(op)} disabled={op === "staff.workflow.read" && !value.includes("staff.execute")}
      onChange={e=>set(e.target.checked?[...value,op]:value.filter(p=>p!==op && !(op==="staff.execute" && p==="staff.workflow.read")))}/>
    {operationLabels[op] || op}
  </label>)}</div>;
}

function ServiceLimit({agent, row, usage, commit, busy, editing, setEditing}) {
  const [limit,setLimit] = useState(String(row.monthly_attempt_limit ?? ""));
  const value = limit === "" ? null : Number(limit);
  return <div className="rounded-xl border p-4">
    <strong>{labels[agent]}</strong>
    <dl className="uq-service-stats">{[["Attempts",usage?.attempts],["Successful",usage?.succeeded],
      ["Measured tokens",usage?.tokens],["Pending",usage?.incomplete]].map(([name,n]) =>
        <div key={name}><dt>{name}</dt><dd>{n?.toLocaleString() ?? (usage ? "0" : "Unavailable")}</dd></div>)}</dl>
    <label>Monthly attempt limit
      <input type="number" min="0" max="1000000000" placeholder="Unlimited" value={limit} disabled={busy}
        onChange={e=>{setLimit(e.target.value);setEditing(e.target.value===String(row.monthly_attempt_limit ?? "") ? "" : agent);}} className="block w-full rounded-lg border p-2"/>
    </label>
    <button className="a-btn a-btn--primary mt-2" disabled={busy || value===(row.monthly_attempt_limit ?? null) ||
      (value!==null && (!Number.isInteger(value) || value<0 || value>1000000000))}
      onClick={()=>commit({action:"quota",agent,revision:row.revision,monthly_attempt_limit:value})}>Save limit</button>
    {editing===agent && <button className="a-btn a-btn--ghost mt-2 ml-2" disabled={busy}
      onClick={()=>{setLimit(String(row.monthly_attempt_limit ?? ""));setEditing("");}}>Discard</button>}
  </div>;
}

function Permissions({data, locationId, commit, busy}) {
  const policy = (location, agent) => data.policies.find(row =>
    row.location_id === location && row.agent === agent);
  const orgOff = policy("*", "*")?.enabled === false;
  const locationOff = policy(String(locationId), "*")?.enabled === false;

  function switchRow(agent, level, title, description) {
    const row = policy(level === "organization" ? "*" : String(locationId), agent);
    const enabled = row?.enabled ?? (agent === "*");
    const restriction = level === "organization" ? "" :
      orgOff || policy("*", agent)?.enabled === false ? "Disabled by organization" :
      agent !== "*" && locationOff ? "Disabled for this location" : "";
    const limited = agent !== "*" && enabled && !data.agents[agent];
    const accessNote = limited && agent === "staff" && !restriction
      ? "Live answers and replay require execution access. This switch only controls whether the agent is enabled."
      : description;
    return <div className="ai-policy" key={level + agent}>
      <div><strong>{title}</strong>{accessNote && <small>{accessNote}</small>}</div>
      <span className="access-status" data-active={enabled && !restriction && !limited}>
        {restriction || (limited ? "Limited access" : enabled ? "Enabled" : "Disabled")}
      </span>
      <button type="button" role="switch" aria-label={title} aria-checked={enabled}
        className="access-switch" disabled={busy || !!restriction}
        onClick={()=>commit({action:"toggle", agent, level, enabled:!enabled, revision:row?.revision || 0})}/>
    </div>;
  }

  return <>
    <section className="ai-box">
      <h3>AI access</h3>
      {switchRow("*","organization","Organization AI","Applies to all locations in this organization.")}
      {switchRow("*","location","Location AI","Applies to all agents at this location.")}
    </section>
    <section className="ai-box">
      <h3>Agents at this location</h3>
      <p>Switches show saved settings. Existing user permissions and subscription limits still apply.</p>
      {Object.entries(labels).map(([agent,title])=>switchRow(agent,"location",title))}
    </section>
  </>;
}

function CreativeLimits({data,locationId,busy,commit,editing,setEditing}) {
  const policy = (location,agent) => data.policies.find(row=>row.location_id===location && row.agent===agent);
  return (
    <section className="ai-box">
      <h3>Monthly attempts (UTC)</h3>
      <p>Each provider attempt counts, including retries. Blank means unlimited. Zero blocks new attempts. Shared billing rules still apply.</p>
      <div className="uq-pair ac-grid mt-4">{["image","formatting"].map(agent=>{
        const row=policy(String(locationId),agent);
        return row ? <ServiceLimit key={agent+":"+locationId+":"+row.revision} {...{row,agent,commit,editing,setEditing}} busy={busy || Boolean(editing && editing!==agent)} usage={data.creative_usage?.[agent]}/> :
          <p key={agent}>Enable {labels[agent]} to configure its limit.</p>;
      })}</div>
    </section>
  );
}

export default function AccessPanel({scope,onBusy,limitsOnly=false,onDirty,dirty}) {
  const [editing, selectEdit] = useState("");
  function setEditing(agent) { selectEdit(agent); onDirty?.(Boolean(agent)); }
  const {organizationId,locationId} = scope;
  const [section, show] = useState("Permissions");
  const {currentData:data,isFetching,isError,refetch}=useGetAiAccessQuery({organizationId,locationId},{refetchOnMountOrArgChange:true,pollingInterval:section==="Security monitor"?30000:0});
  const [update,{isLoading,reset}]=useUpdateAiAccessMutation();
  const ask = useConfirmAction();
  const [revoked,setRevoked]=useState(false);
  const [message,notify]=useState("");
  const [secret,reveal]=useState("");
  const [agent,choose]=useState("guest");
  const [name,rename]=useState("");
  const [permissions,set]=useState([]);
  const busy=isLoading||isFetching;
  async function testSecurity(action) {
    notify("");
    onBusy(true);
    try {
      const result=await update({organizationId,locationId,body:{action}}).unwrap();
      await refetch();
      if(action==="live_check")return notify(`${result.tested} live agent routes blocked the test instruction. Delivery verified in the security monitor.`);
      notify(`${result.tested} agents passed local checks for organization, location, instructions, secrets and masking. See Audit history. Test events are excluded from incident totals.`);
    } catch(e) {
      notify(e.data?.message || "Security checks unavailable.");
    } finally {
      reset();
      onBusy(false);
    }
  }
  async function commit(body) {
    const target=body.level==="organization"?scope.organization+" (all locations)":scope.name;
    if (!await ask(body.action==="quota" ? "Set "+labels[body.agent]+" monthly limit to "+(body.monthly_attempt_limit ?? "unlimited")+" for "+target+"?" : `${body.action==="toggle"?(body.enabled?"Enable":"Disable")+" "+(labels[body.agent]||"AI"):body.action+" credential"} for ${target}? Changes apply to new requests immediately.`, "Confirm change", "Cancel")) return;
    notify(""); reveal(""); onBusy(true);
    try {
      const result=await update({organizationId,locationId,body}).unwrap();
      if(result.token) reveal(result.token);
      if (body.action==="quota") setEditing("");
      notify(body.action==="quota" ? "Monthly limit saved." : "Access updated.");
      await refetch();
    } catch(e) { notify(e.data?.message||"Could not update access."); }
    finally { reset(); onBusy(false); }
  }
  if(!data||isError) return <section className="ai-box">{isFetching?"Loading access…":"Access unavailable."} <button onClick={refetch}>Retry</button></section>;
  if (limitsOnly) return <div className="ai-access">
    <button className="a-btn a-btn--ghost" disabled={busy || dirty || isFetching} onClick={refetch}>Refresh usage</button>
    {message && <p role="status">{message}</p>}
    <CreativeLimits {...{data,locationId,commit,editing,setEditing}} busy={busy || isFetching}/>
  </div>;
  return <div className="ai-access">
    <Sections label="Access sections" names={["Permissions","Credentials","Security monitor","Audit history"]} active={section} select={show} disabled={busy || !!secret}/>
    <div className="ai-title"><h3>{scope.organization} / {scope.name}</h3>
      {section==="Permissions" && <button className="a-btn a-btn--ghost" disabled={busy} onClick={refetch}>Refresh access</button>}
    </div>
    {message && <p role="status">{message}</p>}
    {section==="Permissions" && <Permissions data={data} locationId={locationId} busy={busy} commit={commit}/>}
    <section hidden={section !== "Credentials"} className="ai-box"><h3>Scoped credentials</h3>
      <p>For external services at this location. Built-in apps use deployment identities and the permissions above.</p>
      {secret && <div role="status">Copy this credential now. It will not be shown again.
        <input readOnly aria-label="New credential" value={secret} onFocus={e=>e.target.select()}/>
        <button className="a-btn a-btn--ghost" onClick={()=>reveal("")}>Dismiss</button></div>}
      <details><summary>Issue credential · 90 days</summary>
        <input placeholder="Service name" value={name} maxLength={60} onChange={e=>rename(e.target.value)}/>
        <AiSelect aria-label="Credential agent" value={agent} onChange={e=>{choose(e.target.value);set([]);}}>
          {Object.entries(labels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</AiSelect>
        <Operations options={data.options[agent].filter(p=>p !== "staff.workflow.read" && data.permissions.includes(p))} value={permissions} set={set}/>
        <button className="a-btn a-btn--ghost" disabled={busy||!name.trim()||!permissions.length} onClick={()=>commit({action:"issue",agent,name,permissions})}>Issue credential</button>
      </details>
      {section==="Credentials" && <ActivityList key={String(revoked)} scope={scope} kind={revoked?"revoked":"active"}
        title={revoked?"Revoked credentials":"Unrevoked credentials"}
        controls={<button className="a-btn a-btn--ghost" onClick={()=>setRevoked(!revoked)}>{revoked?"Show unrevoked":"Show revoked"}</button>}
        columns={[
          column("name","Credential",c=><>{c.name}<small className="block">{c.id.slice(0,8)}</small></>),
          column("agent","Agent",c=>labels[c.agent] || c.agent),
          column("permissions","Permissions",c=>c.permissions.join(", "),220),
          timestamp,
          revoked ? column("revoked","Revoked",c=>new Date(c.revoked_at).toLocaleString()) :
            column("expires","Expires",c=>c.expires_at?new Date(c.expires_at).toLocaleDateString():"No expiry"),
          ...revoked?[]:[column("actions","Actions",c=><div className="flex flex-wrap gap-2">
            {labels[c.agent] && <button disabled={busy} className="a-btn a-btn--ghost" onClick={()=>commit({action:"rotate",client_id:c.id})}>Rotate</button>}
            <button disabled={busy} className="a-btn a-btn--ghost" onClick={()=>commit({action:"revoke",client_id:c.id})}>Revoke</button>
          </div>,200)]
        ]}/>}
    </section>
    {section==="Security monitor" && <>
      <SecurityMonitor rows={data.security} refresh={refetch} busy={busy}/>
      {data.localChecks && <div className="ai-box ai-title">
        <p>Test all five agent routes with synthetic inputs. Records local audit events without running models or changing access.</p>
        <button type="button" className="a-btn a-btn--ghost" disabled={busy} onClick={()=>testSecurity("guardrail_test")}>Run local security checks</button>
      </div>}
      {data.localChecks && <div className="ai-box ai-title">
        <p>Send a fixed test instruction through each enabled route. This adds five real block events to the monitor.</p>
        <button className="a-btn a-btn--ghost" disabled={busy} onClick={()=>testSecurity("live_check")}>Verify event delivery</button>
      </div>}
    </>}
    {section==="Audit history" && <section className="ai-box">
      <ActivityList scope={scope} kind="events" title="Access changes" columns={[
        timestamp,
        column("actor","Changed by",e=>e.action==="guardrail_test"?"Local test":e.action==="guardrail"?"AI security":e.actor==="local-migration"?"Credential migration":e.actor==="local-verification"?"Local verification":"User "+e.actor),
        column("level","Scope",e=>e.detail.level || (e.location_id==="*"?"Organization":"Location")),
        column("agent","Agent",e=>labels[e.detail.agent] || e.detail.agent || "All agents"),
        column("action","Change",e=>e.action==="guardrail_test"?"Security test":e.action==="guardrail"?securityLabels[e.detail.category]:e.action==="set"?(e.detail.enabled?"Enabled / updated":"Disabled"):[e.action,e.detail.previous?.slice(0,8)].join(" "))
      ]}/>
    </section>}
  </div>;
}
