import AiSelect from "../AiSelect";
import { createElement } from "react";
import { FiChevronRight, FiSliders, FiCpu, FiGitBranch, FiAlertTriangle } from "react-icons/fi";
import { agents, providers } from "../agentRegistry";
import "./routing.css";

export const sharedRoutes = [
  { id: "global", name: "Global defaults", icon: FiSliders },
  { id: "organization", name: "Organization defaults", icon: FiSliders },
];
const defaults = { id: "", name: "Location defaults", icon: FiSliders };
export function RouteDirectory({ data, value, onChange, busy, models = false }) {
  const items = models ? [...(data?.parents ? sharedRoutes : []), defaults, ...agents.filter(a=>a.id!=="image" || data?.parents)] : agents;
  return <nav className="ai-box route-directory" aria-label={models ? "Model settings for" : "Choose agent"}>
    <div className="route-directory-head"><h3>{models ? "Model routes" : "All agents"}</h3><span>{items.length}</span></div>
    <label className="route-mobile">{models ? "Model settings for" : "Choose agent"}
      <AiSelect aria-label={models ? "Model settings for" : "Choose agent"} value={value} disabled={busy} onChange={event => onChange(event.target.value)}>
        {items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </AiSelect>
    </label>
    <div className="route-options">{items.map(item => {
      const route = item.id ? data?.parents?.[item.id] || data?.agents?.[item.id] : data;
      return <button type="button" key={item.id} disabled={busy} aria-pressed={value === item.id}
        onClick={() => onChange(item.id)}>
        <RouteIcon item={item}/>
        <span><b>{item.name}</b><small>{models ? item.id === "image" ? "OpenAI credential" : route?.primary?.model || (route ? "Not configured" : "Unavailable") : item.source}</small></span>
        {route && !route.primary ? <FiAlertTriangle aria-label="Missing primary model" className="warn"/> : <FiChevronRight/>}
      </button>;
    })}</div>
  </nav>;
}

export function RouteIcon({ item = defaults }) {
  return <span className={"route-icon tone-" + (item.id || "default")}>{createElement(item.icon)}</span>;
}

export function RouteSummary({ route }) {
  return <div className="route-pair ac-grid">
    {["primary", "fallback"].map(slot => {
      const target = route?.[slot];
      return <div key={slot} className="route-node">
        <span>{slot === "primary" ? <FiCpu/> : <FiGitBranch/>}{slot === "primary" ? "Primary model" : "Fallback model"}</span>
        <strong>{target?.model || (!route ? "Unavailable" : slot === "primary" ? "Not configured" : "Off")}</strong>
        <small>{target ? providers[target.provider] || target.provider : !route ? "Check the gateway" :
          slot === "primary" ? "Choose a model in routing" : "No secondary provider"}</small>
      </div>;
    })}
  </div>;
}

export function Compatibility({ agent, primary }) {
  if (agent === "formatting") return <p>Choose OpenAI models with JSON support for both primary and fallback.</p>;
  if (!["staff", "guest"].includes(agent)) return null;
  const task = agent === "staff" ? "Staff Help streams from the selected model. Choose OpenAI as primary or fallback for reports and guide retrieval." : "Structured Guest answers require OpenAI.";
  return <p className={"route-advice" + (primary?.provider !== "openai" ? " caution" : "")}>
    {primary?.provider !== "openai" && <FiAlertTriangle/>}
    {task}{agent !== "staff" && primary?.provider !== "openai" ? " This primary model does not support that workflow in Movira." : ""}
  </p>;
}
