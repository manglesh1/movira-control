import { useState } from "react";
import { useSelector } from "react-redux";
import { resolveApiBaseUrl } from "../../../../api/resolveApiBaseUrl";
import { providers } from "../agentRegistry";
import { useConfirmAction } from "../useConfirmAction";

export default function ProviderLibrary({ agent, selected, level, locationId, organizationId,
  busy, onBusy, onSaved, onDirty, refreshHistory }) {
  const token = useSelector(state => state.auth.token);
  const ask = useConfirmAction();
  const [editing, setEditing] = useState("");
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const image = agent === "image";
  const scope = level !== "location" ? level : agent ? "agent" : "location";
  const sources = image ? { openai: selected.image_key_source } : selected.sources || {};

  function edit(provider) {
    setEditing(provider);
    setKey("");
    setError("");
    onDirty(false);
    onSaved("");
  }

  async function save(provider, remove) {
    if (busy || (!remove && !key.trim())) return;
    const reach = { global: "all organizations", organization: "organization #" + organizationId,
      location: "location #" + locationId, agent: "this agent at location #" + locationId }[scope];
    if (!await ask((remove ? "Remove" : "Save") + " the " + providers[provider] + " key for " + reach +
      "? Routes using this credential will update immediately.", remove ? "Remove key" : "Save key", "Cancel")) return;
    onBusy(true);
    setError("");
    try {
      const response = await fetch(resolveApiBaseUrl() + "/saas/agents/models/" + locationId +
        "?organizationId=" + organizationId, {
        method: "PUT", credentials: "include",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ level, revision: selected.revision, parent_version: selected.parent_version,
          image, agent: scope === "agent" && !image ? agent : undefined,
          credential_provider: provider, remove_key: remove, credential_key: remove ? null : key.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.message || "Credential update failed.");
      edit("");
      const refreshed = await refreshHistory();
      onSaved(refreshed.error ? "Saved. Refresh to verify." : providers[provider] + " credential updated.");
    } catch (e) {
      setError(e.message);
    } finally {
      onBusy(false);
    }
  }

  return <div className="route-form">
    <small>One encrypted key per provider at this level. Removing an override restores the nearest parent key.</small>
    {Object.entries(providers).filter(([id]) => image ? id === "openai" :
      id !== "local" || level === "location").map(([id, name]) => {
      const own = sources[id] === scope;
      return <div className="credential-row" key={id}>
        <div className="route-section-heading">
          <div><strong>{name}</strong><br/><small>{own ? "Saved here" :
            sources[id] ? "Inherited from " + sources[id] : "No key configured"}</small></div>
          <div className="route-actions">
            {own && <button className="route-link" disabled={busy || !!editing} onClick={() => save(id, true)}>Remove</button>}
            <button className="a-btn a-btn--ghost" disabled={busy || !!editing}
              onClick={() => edit(id)}>{own ? "Replace" : sources[id] ? "Override" : "Add key"}</button>
          </div>
        </div>
        {editing === id && <form className="route-actions" onSubmit={e => { e.preventDefault(); save(id, false); }}>
          <input aria-label={name + " API key"} type="password" autoComplete="new-password" placeholder="Enter API key"
            maxLength={512} required disabled={busy} value={key} onChange={e => {
              setKey(e.target.value); onDirty(!!e.target.value);
            }}/>
          <button type="button" className="route-link" disabled={busy} onClick={() => edit("")}>Cancel</button>
          <button className="a-btn a-btn--primary" disabled={busy || !key.trim()}>Save key</button>
        </form>}
      </div>;
    })}
    {error && <p role="alert" className="route-advice caution">{error}</p>}
  </div>;
}
