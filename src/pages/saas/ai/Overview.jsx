import AiSelect from "./AiSelect";
import { createElement } from "react";
import { useState } from "react";
import { FiActivity, FiAlertCircle, FiArrowRight, FiCheckCircle, FiChevronRight, FiCpu, FiDatabase,
  FiGitBranch, FiLayers } from "react-icons/fi";
import { agents as directory, providers } from "./agentRegistry";
const agents = directory.filter(a=>a.id!=="image");
import { routeSummary, summarizePeriod } from "./dashboardData";

const format = n => n == null ? "—" : n.toLocaleString();
const palette = ["#0d9488", "#6366db", "#e59534", "#3794d0", "#bd6195", "#69954a"];
const monthName = month => new Date(month + "-01T00:00:00Z").toLocaleDateString("en", {
  month: "long", year: "numeric", timeZone: "UTC",
});

function Distribution({ period, go }) {
  const [hover, highlight] = useState(null);
  const selected = period?.segments[hover];
  return <section className="ai-box dash-chart">
    <div className="dash-heading"><h3>Token distribution</h3>
      <button onClick={() => go("Usage & quotas", "Gateway limits")}>View usage <FiArrowRight/></button></div>
    {!period ? <p>Statement unavailable for this location.</p> : !period.attempts ? <p>No provider activity this month.</p> :
      <div className="dash-distribution">
        <div className="dash-ring" aria-hidden="true">
          <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="51" stroke="var(--stroke-soft)"/>
            {period.segments.map((row, i) => row.share > 0 && <circle key={i} cx="60" cy="60" r="51" pathLength="100"
              stroke={palette[i % palette.length]} strokeDasharray={Math.max(.01, row.share - (row.share < 100 ? Math.min(.55, row.share / 4) : 0)) + " 100"}
              strokeDashoffset={-row.start} opacity={selected && hover !== i ? .25 : 1}/>)}</svg>
          <div><strong>{selected ? selected.total_tokens == null || !period.tokens ? "—" : selected.share.toFixed(1) + "%" : format(period.tokens)}</strong>
            <small>{selected ? "of known tokens" : "known tokens"}</small></div>
        </div>
        <div className="dash-legend">{period.segments.map((row, i) =>
          <button key={JSON.stringify([row.provider, row.model])} onMouseEnter={() => highlight(i)} onMouseLeave={() => highlight(null)}
            onFocus={() => highlight(i)} onBlur={() => highlight(null)} onClick={() => go("Usage & quotas", "Gateway limits")}>
            <i style={{ background: palette[i % palette.length] }}/><span>{row.model}<small>{providers[row.provider] || row.provider} · {format(row.attempts)} {row.attempts === 1 ? "attempt" : "attempts"}</small></span>
            <b>{row.total_tokens == null ? "Unknown" : format(row.total_tokens)}{row.unknown > 0 && row.total_tokens != null ? "*" : ""}</b>
          </button>)}</div>
      </div>}
    {period?.unknown > 0 && <small>Missing counters are excluded. An asterisk marks a partial total.</small>}
  </section>;
}

function Checks({ data, enabled, go, setAgent, routes }) {
  const current = data?.usage_statements?.[0];
  const balance = data?.shadow_quota;
  const checks = [
    [current?.reconciliation === "matched", "Usage ledger", !current ? "Unavailable" : current.unknown ?
      format(current.unknown) + " incomplete attempts" : current.reconciliation === "matched" ? "Internal totals match" : current.reconciliation,
      () => go("Usage & quotas", "Billing periods")],
    [routes.configured === agents.length, "Model routing", routes.configured == null ? "Unavailable" :
      routes.configured === agents.length ? "All agents have a primary model" : (agents.length - routes.configured) + " without a primary model", () => go("Models")],
    [enabled, "Calendar registration", enabled == null ? "Unavailable" : enabled ? "Registered for this location" : "Registration required",
      () => { setAgent("calendar"); go("Agents"); }],
    [balance && !balance.pending_attempts, "Token reservations", !balance ? "Unavailable" : balance.pending_attempts ?
      format(balance.pending_attempts) + " awaiting review" : "No unresolved holds", () => go("Usage & quotas", "Gateway limits")],
  ];
  const issues = checks.filter(([ok]) => !ok).length;
  return <section className="ai-box dash-checks">
    <div className="dash-heading"><h3>Current checks</h3><span className={"dash-tag " + (issues ? "warn" : "ok")}>{issues ? issues + " to review" : "All clear"}</span></div>
    {checks.sort(([a], [b]) => Number(!!a) - Number(!!b)).map(([ok, title, text, action]) =>
      <button key={title} className="dash-check" onClick={action}>
        {ok ? <FiCheckCircle className="ok"/> : <FiAlertCircle className="warn"/>}
        <span>{title}<small>{text}</small></span><FiChevronRight/>
      </button>)}
  </section>;
}

export default function Overview({ data, operations, enabled, go, setAgent, loading, overviewFailed, gatewayFailed }) {
  const [month, choose] = useState("");
  const statements = data?.usage_statements || [];
  const period = summarizePeriod(statements.find(p => p.month === month) || statements[0]);
  const routes = routeSummary(agents, data);
  const count = operations?.reduce((n, row) => n + row.count, 0);
  const latest = data?.history?.filter(r => !r.is_test).slice(0, 5) || [];
  if (loading) return <div className="ai-box" role="status">Loading location activity…</div>;
  const metrics = [
    [FiDatabase, "Known tokens", format(period?.tokens), period ? period.unknown ? format(period.unknown) + " incomplete attempts" : "Measured usage" : "Statement unavailable", "Gateway limits"],
    [FiActivity, "Provider attempts", format(period?.attempts), period ? format(period.fallbacks) + " fallback attempts" : "Statement unavailable", "Gateway limits"],
    [FiLayers, "Business requests", format(count), operations ? "All time · Recorded operations" : "Reader unavailable", "Requests"],
    [FiGitBranch, "Agent routes", routes.configured == null ? "—" : routes.configured + " / " + agents.length, routes.configured == null ? "Routes unavailable" : routes.custom + (routes.custom === 1 ? " custom route" : " custom routes") + " · Current", null],
  ];
  return <>
    {(gatewayFailed || overviewFailed) && <div className="ai-box" role="alert">{gatewayFailed && "Model gateway unavailable. "}{overviewFailed && "Business request totals unavailable. "}Refresh to retry.</div>}
    <div className="dash-period">
      <small>Provider usage excludes route tests.</small>
      {period && <label>UTC month <AiSelect aria-label="Overview usage month" value={period.month} onChange={e => choose(e.target.value)}>
        {statements.map(p => <option key={p.month} value={p.month}>{monthName(p.month)}</option>)}</AiSelect></label>}</div>
    <div className="dash-metrics">{metrics.map(([Icon, label, value, note, target], i) =>
      <button className="ai-box" key={label} onClick={() => target ? go("Usage & quotas", target, i < 2 ? period?.month : "") : go("Models")}>
        <span>{createElement(Icon)}{label}</span><strong>{value}</strong><small>{note}</small>
      </button>)}</div>
    <div className="dash-grid"><Distribution key={period?.month} period={period} go={(page, section) => go(page, section, period?.month)}/>
      <Checks {...{ data, enabled, go, setAgent, routes }}/></div>
    <div className="dash-grid">
      <section className="ai-box"><div className="dash-heading"><h3>Agent routing</h3><button onClick={() => go("Models")}><FiCpu/> Manage models</button></div>
        <div className="dash-route dash-labels"><span>Agent</span><span>Primary model</span><span>Route</span><span/></div>
        {routes.rows.map(({ name, id, icon: Icon, route }) => <button className="dash-route" key={id}
          onClick={() => { setAgent(id); go("Agents"); }}>
          <span><i className="ai-icon">{createElement(Icon)}</i>{name}</span><span>{route?.primary?.model || (route ? "Not set" : "Unavailable")}</span>
          <span className="dash-tag">{route ? route.inherit ? "Inherited" : "Custom" : "Unknown"}</span><FiChevronRight/>
        </button>)}
      </section>
      <section className="ai-box"><div className="dash-heading"><h3>Recent attempts</h3><button onClick={() => go("Jobs & audit")}>View audit <FiArrowRight/></button></div>
        {!latest.length && <p>{data ? "No generation attempts in recent history." : "History unavailable."}</p>}
        {latest.map(row => <div key={row.request_id + row.slot} className="dash-log">
          <span>{row.model}<small>{new Date(row.created_at).toLocaleString(undefined, {dateStyle:"medium",timeStyle:"short"})}</small></span>
          <span className={"dash-tag " + (row.status === "ok" ? "ok" : "warn")}>{row.status === "ok" ? "Success" : row.status}</span>
        </div>)}
      </section>
    </div>
  </>;
}
