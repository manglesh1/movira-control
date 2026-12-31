import { useGetAiAccessQuery } from "../../../../features/saas/moviraControlApi";
import { FiArrowRight, FiBookOpen, FiCheckSquare, FiShield, FiSettings } from "react-icons/fi";
import { agents } from "../agentRegistry";
import { Compatibility, RouteDirectory, RouteIcon, RouteSummary } from "./RouteDirectory";

export default function AgentDetail({ agent, setAgent, scope, enabled, data, go, busy, children }) {

  const access = useGetAiAccessQuery({ organizationId: scope.organizationId, locationId: scope.locationId },
    { refetchOnMountOrArgChange: true });
  const permitted = access.currentData?.agents?.[agent];
  const saved = data?.agents?.[agent];
  const item = agents.find(a => a.id === agent);
  return <div className="route-layout">
    <RouteDirectory data={data} value={agent} onChange={setAgent} busy={busy}/>
    <div className="route-content">
      <section className="ai-box">
        <header className="route-heading">
          <RouteIcon item={item}/><div><h2>{item.name}</h2><small>{item.source} · {item.owner}</small></div>
          <button className="a-btn a-btn--primary" disabled={busy} onClick={() => go(agent==="image"?"Knowledge":"Models")}><FiSettings/>Manage routing</button>
        </header>
        <div className="route-actions">{item.operations.map(op => <span key={op}>{op}</span>)}</div>
        <div className="route-registration">
          <b>Agent access</b>
          <span>{access.isError ? "Unavailable" : permitted == null ? "Checking…" : permitted ? "Allowed" : "Restricted"}</span>
          <button className="a-btn a-btn--ghost" disabled={busy} onClick={() => go("Access & security")}>Manage access</button>
        </div>
        {agent === "calendar" && <div className="route-registration">
          <b>Calendar registration</b><span>{enabled == null ? "Unavailable" : enabled ? "Enabled" : "Inactive"}</span>
          <small>Manage regional sources in Admin → CRM → Settings → Calendar AI.</small>
        </div>}
        {agent==="image" ? <p>Models are selected by product in Knowledge / Product design.</p> : <>
        <div className="route-section-heading"><h3>Model routing</h3>
          <span className="dash-tag">{saved ? saved.inherit ? "Inherited from location" : "Agent override" : "Unavailable"}</span>
        </div>
        <RouteSummary route={saved}/>
        <Compatibility agent={agent} primary={saved?.primary}/></>}
      </section>

      <section className="ai-box route-guidance">
        <div><FiShield/><div><h3>Access and execution</h3><p>{item.controls}</p></div></div>
        <div><FiBookOpen/><div><h3>Knowledge and data</h3><p>{item.knowledge}</p></div></div>
        <div><FiCheckSquare/><div><h3>Manager review</h3><p>{item.review}</p></div></div>
        <button className="route-link" disabled={busy} onClick={() => go(item.ledger ? "Usage & quotas" : "Knowledge", "Requests")}>
          {item.ledger ? "View location requests" : "View knowledge sources"} <FiArrowRight/>
        </button>
      </section>
      {["image","formatting"].includes(agent) && <button className="a-btn" disabled={busy}
        onClick={()=>go("Usage & quotas","Creative services")}>View usage and limits</button>}
      {children}
    </div>
  </div>;
}
