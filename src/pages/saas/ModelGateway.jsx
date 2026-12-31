import { useState } from "react";
import { useSelector } from "react-redux";
import { resolveApiBaseUrl } from "../../api/resolveApiBaseUrl";

import { agents, providers } from "./ai/agentRegistry";
import { FiPlay, FiSave } from "react-icons/fi";
import ProviderLibrary from "./ai/routing/ProviderLibrary";
import { sharedRoutes, RouteDirectory, RouteIcon, RouteSummary, Compatibility } from "./ai/routing/RouteDirectory";
import DeploymentFields from "./ai/routing/DeploymentFields";
import { routeError } from "./ai/routing/routeValidation";

import { useConfirmAction } from "./ai/useConfirmAction";

const empty = { provider: "gemini", model: "", port: 11434 };

export default function ModelGateway({ agent, setAgent, dirty, busy, ...props }) {
  const { data, onDirty } = props;
  const level = data.parents?.[agent] ? agent : "location";
  const image = agent === "image";
  const selected = level !== "location" ? data.parents[level] : agent && !image ? data.agents?.[agent] : data;
  const parent = agent && level === "location" ? data : level === "organization" ? data.parents.global : data.parents?.organization;
  const [library, setLibrary] = useState(false);
  const [notice, setNotice] = useState("");
  const ask = useConfirmAction();
  async function switchAgent(next) {
    if (agent === next || busy) return;
    if (dirty && !await ask("Switching routes will discard the unsaved model settings and any keys you entered.")) return;
    onDirty(false);
    setNotice("");
    setAgent(next);
  }
  const item = [...agents, ...sharedRoutes].find(row => row.id === agent);
  const inherited = agents.filter(row => data.agents?.[row.id]?.inherit).map(row => row.name);
  return <div className="route-layout">
    <RouteDirectory models value={agent} onChange={switchAgent} busy={busy} data={data}/>
    <section className="ai-box route-editor">
      <header className="route-heading">
        <RouteIcon item={item}/>
        <div><h2>{item?.name || "Location defaults"}</h2>
          <small>{image ? "Image models are managed in Knowledge → Product design." :
            level === "global" ? "Shared by organizations without an override" :
            level === "organization" ? "Organization #" + props.organizationId + " · Applies to inheriting locations" :
            agent ? selected?.inherit ? "Using location defaults" : "Agent override" :
            inherited.length ? "Used by " + inherited.join(", ") : "Location #" + props.locationId}</small>
        </div>
        <span className={dirty ? "dash-tag route-pending" : "dash-tag"}>{dirty ? "Unsaved changes" : "Revision " + selected?.revision}</span>
      </header>
      {notice && <p className="route-advice" role="status">{notice}</p>}
      {data.parents && !image && <div className="route-switch" aria-label="Model settings">
        {["Model routing", "Provider credentials"].map((name, index) =>
          <button key={name} type="button" aria-pressed={library === !!index} disabled={busy}
            onClick={async () => {
              if (library === !!index || (dirty && !await ask("Discard unsaved changes?"))) return;
              onDirty(false); setNotice(""); setLibrary(!!index);
            }}>{name}</button>)}
      </div>}
      {selected ? (image || library ? <ProviderLibrary key={[agent, selected.revision, selected.parent_version].join("/")} {...props}
        selected={selected} agent={agent} level={level} onSaved={setNotice} busy={busy}/> :
        <RouteEditor key={[agent, selected.revision, selected.parent_version].join("/")} {...props} dirty={dirty} selected={selected}
          level={level} parent={parent} agent={level === "location" ? agent : ""} onSaved={setNotice}
          editDefaults={() => switchAgent(agent && level === "location" ? "" : level === "organization" ? "global" : "organization")}/>)
        : <p role="alert">Agent routing unavailable. Location defaults are unchanged.</p>}
    </section>
  </div>;
}

function RouteEditor({ level, parent, locationId, organizationId, data, selected, agent, refreshHistory, onDirty, onBusy, onSaved, dirty, editDefaults }) {
  const token = useSelector(state => state.auth.token);
  const url = resolveApiBaseUrl() + "/saas/agents/models/" + locationId;
  const [inherit, setInherit] = useState(Boolean(parent && selected.inherit && parent.primary));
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
  const issue = level !== "location" && [config.primary, config.fallback].some(t => t?.provider === "local" && keys.local) ? "Keep local keys at the location." : inherit ? (!parent?.primary ? "Configure the parent default first." : "") : routeError(config, keys);
  function reset() {
    setCustomEdited(false);
    setConfig({ ...selected, primary: selected.primary || empty });
    setInherit(Boolean(parent && selected.inherit && parent.primary));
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
    if (!test && inherit && agent && !selected.inherit &&
      !await ask("This removes the saved custom route and its private keys. The agent will use location defaults.", "Use location defaults", "Cancel")) return;
    if (!test && level !== "location" && !await ask("Apply this change to all inheriting " +
      (level === "global" ? "organizations?" : "locations in organization #" + organizationId + "?"), "Save routing", "Cancel")) return;
    setBusy(true);
    onBusy(true);
    setMessage("");
    const target = item => item && ({ ...item, key: keys[item.provider] || undefined });
    try {
      const response = await fetch(url + (test ? "/test" : "") + "?organizationId=" + organizationId, {
        method: test ? "POST" : "PUT", credentials: "include",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ level, agent: agent || undefined, revision: selected.revision,
          parent_version: selected.parent_version, ...(inherit ? { inherit: true } :
            { primary: target(config.primary), fallback: target(config.fallback) }) }),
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
        const recovered = result.attempts.some(a =>
          a.slot === "fallback" && a.operation === "text_failover" && a.status === "ok"
        );
        const summary = result.passed ? "Passed. " : recovered
          ? "Text fallback succeeded. Review the failed checks before saving. "
          : "Review failed checks. ";
        setMessage(summary + result.attempts.map(a =>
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
          "Saved " + (inherit ? "inheritance" : agent ? "agent override" : level + " defaults"));

      }
    } catch (error) {
      setMessage(error.message || "Could not reach the model gateway.");
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  return <form className="route-form" onSubmit={event => { event.preventDefault(); submit(false); }}>
    {parent && <div className="route-switch" role="group" aria-label="Route source">
      <button type="button" disabled={busy} aria-pressed={inherit} onClick={() => setMode(true)}>Use {agent ? "location" : level === "organization" ? "global" : "organization"} defaults</button>
      <button type="button" disabled={busy} aria-pressed={!inherit} onClick={() => setMode(false)}>Customize {agent ? "agent" : level}</button>
    </div>}
    {inherit && customEdited && <p className="route-advice">Custom edits are paused. Switch back to continue editing or discard them.</p>}
    {inherit ? <>
      <RouteSummary route={parent}/>
      <div className="route-section-heading">
        <small>{selected.inherit ? "Parent model changes apply automatically." :
          agent ? "Saving removes this override and its private keys." : "Local provider credentials are retained."}</small>
        <button className="route-link" type="button" disabled={busy} onClick={editDefaults}>Edit parent defaults</button>
      </div>
    </> : <>
      <div className="route-pair ac-grid">
        {["primary", "fallback"].map(slot => <DeploymentFields key={slot} slot={slot} config={config}
          keys={keys} disabled={busy} onChange={value => { const next = { ...config, [slot]: value }; edited(next, keys); setConfig(next); }}
          onKey={(name, value) => { const next = { ...keys, [name]: value }; edited(config, next); setKeys(next); }}/>)}
      </div>
      {agent && <small>Keys inherit from the location, organization or global library unless overridden for this agent.</small>}
    </>}
    <Compatibility agent={agent} primary={inherit ? parent.primary : config.primary}/>
    {!agent && level === "location" && config.primary?.provider !== "openai" && ["guest", "staff"].some(id => data.agents?.[id]?.inherit) &&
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
