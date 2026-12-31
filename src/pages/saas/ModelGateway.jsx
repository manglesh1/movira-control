import { useState } from "react";
import { useSelector } from "react-redux";
import { resolveApiBaseUrl } from "../../api/resolveApiBaseUrl";

import { agents, providers } from "./ai/agentRegistry";
import { FiPlay, FiSave } from "react-icons/fi";
import { RouteDirectory, RouteIcon, RouteSummary, Compatibility } from "./ai/routing/RouteDirectory";
import DeploymentFields from "./ai/routing/DeploymentFields";
import { routeError } from "./ai/routing/routeValidation";

import { useConfirmAction } from "./ai/useConfirmAction";

const empty = { provider: "gemini", model: "", port: 11434 };

export default function ModelGateway({ agent, setAgent, dirty, busy, ...props }) {
  const { data, onDirty } = props;
  const selected = agent ? data.agents?.[agent] : data;
  const [notice, setNotice] = useState("");
  const ask = useConfirmAction();
  async function switchAgent(next) {
    if (agent === next || busy) return;
    if (dirty && !await ask("Switching routes will discard the unsaved model settings and any keys you entered.")) return;
    onDirty(false);
    setNotice("");
    setAgent(next);
  }
  const item = agents.find(row => row.id === agent);
  const inherited = agents.filter(row => data.agents?.[row.id]?.inherit).map(row => row.name);
  return <div className="route-layout">
    <RouteDirectory models value={agent} onChange={switchAgent} busy={busy} data={data}/>
    <section className="ai-box route-editor">
      <header className="route-heading">
        <RouteIcon item={item}/>
        <div><h2>{item?.name || "Location defaults"}</h2>
          <small>{agent ? selected?.inherit ? "Inherited from location" : "Agent override" :
            inherited.length ? "Used by " + inherited.join(", ") : "No agents currently inherit this route"}</small>
        </div>
        <span className={dirty ? "dash-tag route-pending" : "dash-tag"}>{dirty ? "Unsaved changes" : "Revision " + data.revision}</span>
      </header>
      {notice && <p className="route-advice" role="status">{notice}</p>}
      {selected ? <RouteEditor key={agent + "/" + data.revision} {...props} dirty={dirty} selected={selected}
        agent={agent} onSaved={setNotice} editDefaults={() => switchAgent("")}/>
        : <p role="alert">Agent routing unavailable. Location defaults are unchanged.</p>}
    </section>
  </div>;
}

function RouteEditor({ locationId, organizationId, data, selected, agent, refreshHistory, onDirty, onBusy, onSaved, dirty, editDefaults }) {
  const token = useSelector(state => state.auth.token);
  const url = resolveApiBaseUrl() + "/saas/agents/models/" + locationId;
  const [inherit, setInherit] = useState(Boolean(agent && selected.inherit));
  const [config, setConfig] = useState(() => ({ ...selected, primary: selected.primary || empty }));
  const ask = useConfirmAction();
  const [customEdited, setCustomEdited] = useState(false);
  function setMode(next) {
    if (next === inherit || busy) return;
    onSaved("");
    setInherit(next);
    setMessage("");
    onDirty(customEdited || next !== Boolean(selected.inherit));
  }
  const [keys, setKeys] = useState({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const issue = inherit ? (!data.primary ? "Configure the location default first." : "") : routeError(config, keys);
  function reset() {
    setCustomEdited(false);
    setConfig({ ...selected, primary: selected.primary || empty });
    setInherit(Boolean(agent && selected.inherit));
    setMessage("");
    setKeys({});
    onDirty(false);
    onSaved("");
  }
  function edited(next, nextKeys) {
    const changed = Object.values(nextKeys).some(Boolean) ||
      JSON.stringify(next) !== JSON.stringify({ ...selected, primary: selected.primary || empty });
    setCustomEdited(changed);
    onDirty(changed || inherit !== Boolean(selected.inherit));
    setMessage("");
    onSaved("");
  }
  async function submit(test) {
    if (busy || issue || (!test && (!dirty || (inherit && selected.inherit)))) return;
    if (!test && inherit && !selected.inherit &&
      !await ask("This removes the saved custom route and its private keys. The agent will use location defaults.", "Use location defaults", "Cancel")) return;
    setBusy(true);
    onBusy(true);
    setMessage("");
    const target = item => item && ({ ...item, key: keys[item.provider] || undefined });
    try {
      const response = await fetch(url + (test ? "/test" : "") + "?organizationId=" + organizationId, {
        method: test ? "POST" : "PUT", credentials: "include",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify(inherit ? { agent, inherit: true, revision: data.revision } :
          { agent: agent || undefined, revision: data.revision, primary: target(config.primary), fallback: target(config.fallback) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      if (test) {
        await refreshHistory();
        if (typeof result.passed !== "boolean" || !result.attempts?.length ||
            result.attempts.some(a => !a.operation)) {
          setMessage("Incomplete route test. Update the AI gateway and retest both model slots.");
          return;
        }
        setMessage((result.passed ? "Passed. " : "Review failed checks. ") + result.attempts.map(a =>
          [a.slot, a.operation?.replaceAll("_", " "), providers[a.provider], a.model,
            ({429:"429 · Rate limited",503:"503 · Temporarily unavailable"})[a.status] || a.status]
            .filter(Boolean).join(" / ")
        ).join(" | "));
      } else {
        setCustomEdited(false);
        setKeys({});
        onDirty(false);
        const refreshed = await refreshHistory();
        onSaved(refreshed.error ? "Saved. Refresh to verify the configuration." :
          "Saved " + (inherit ? "location inheritance" : agent ? "agent override" : "location defaults") + " · Revision " + result.revision);

      }
    } catch (error) {
      setMessage(error.message || "Could not reach the model gateway.");
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  return <form className="route-form" onSubmit={event => { event.preventDefault(); submit(false); }}>
    {agent && <div className="route-switch" role="group" aria-label="Route source">
      <button type="button" disabled={busy} aria-pressed={inherit} onClick={() => setMode(true)}>Use location defaults</button>
      <button type="button" disabled={busy} aria-pressed={!inherit} onClick={() => setMode(false)}>Customize this agent</button>
    </div>}
    {inherit && customEdited && <p className="route-advice">Custom edits are paused. Switch back to continue editing or discard them.</p>}
    {inherit ? <>
      <RouteSummary route={data}/>
      <div className="route-section-heading">
        <small>{selected.inherit ? "Changes to the location route apply automatically." :
          "Saving removes this override and its private keys."}</small>
        <button className="route-link" type="button" disabled={busy} onClick={editDefaults}>Edit location defaults</button>
      </div>
    </> : <>
      <div className="route-pair ac-grid">
        {["primary", "fallback"].map(slot => <DeploymentFields key={slot} slot={slot} config={config}
          keys={keys} disabled={busy} onChange={value => { const next = { ...config, [slot]: value }; edited(next, keys); setConfig(next); }}
          onKey={(name, value) => { const next = { ...keys, [name]: value }; edited(config, next); setKeys(next); }}/>)}
      </div>
      {agent && <small>Location keys are reused unless you provide a separate key for this agent.</small>}
    </>}
    <Compatibility agent={agent} primary={inherit ? data.primary : config.primary}/>
    {!agent && config.primary?.provider !== "openai" && ["guest", "staff"].some(id => data.agents?.[id]?.inherit) &&
      <p className="route-advice caution">Check inherited routes. Structured Guest answers and Staff planning require OpenAI.</p>}
    {issue && <p className="route-advice caution" role="alert">{issue}</p>}
    {dirty && <small>Saved route · {selected.primary?.model || "Not configured"} · Fallback {selected.fallback?.model || "off"}</small>}
    <footer className="route-footer">
      <small>Tests send sample prompts to configured models without saving. They check model responses, not agent access.</small>
      <div>
        {dirty && <button type="button" disabled={busy} className="route-link" onClick={async () => { if (await ask("Restore the saved route and clear any keys you entered?")) reset(); }}>Discard changes</button>}
        <button type="button" className="a-btn a-btn--ghost" disabled={busy || !!issue} onClick={() => submit(true)}><FiPlay/>Test route</button>
        {(!inherit || dirty) && <button className="a-btn a-btn--primary" disabled={busy || !dirty || !!issue || (inherit && selected.inherit)}><FiSave/>Save routing</button>}
      </div>
    </footer>
    {(busy || message) && <p className="route-advice" role="status">{busy ? "Contacting gateway…" : message}</p>}
  </form>;
}
