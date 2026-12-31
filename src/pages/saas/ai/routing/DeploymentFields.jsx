import AiSelect from "../AiSelect";
import { FiCpu, FiGitBranch, FiKey } from "react-icons/fi";
import { providers } from "../agentRegistry";

export default function DeploymentFields({ slot, config, keys, onKey, onChange, disabled }) {
  const item = config[slot];
  const primary = slot === "primary";
  const saved = item && config.configured?.includes(item.provider);
  const shared = !primary && item?.provider === config.primary.provider;
  return <fieldset className="route-field" disabled={disabled}>
    <legend>{primary ? <FiCpu/> : <FiGitBranch/>}{primary ? "Primary model" : "Fallback model"}</legend>
    <small>{primary ? "Used first for this route." : "Used after eligible primary failures."}</small>
    <label>Provider
      <AiSelect disabled={disabled} aria-label={primary ? "Primary provider" : "Fallback provider"} value={item?.provider || ""} onChange={e => onChange(e.target.value ?
        { provider: e.target.value, model: "", port: 11434 } : null)}>
        {!primary && <option value="">Off</option>}
        {Object.entries(providers).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </AiSelect>
    </label>
    {item ? <>
      <label>Model ID<input required maxLength={120} autoComplete="off" spellCheck={false} value={item.model}
        placeholder="Enter the exact model ID" onChange={e => onChange({ ...item, model: e.target.value })}/></label>
      {item.provider === "local" && <label>Local server port · 127.0.0.1
        <input type="number" required min="1024" max="65535" value={item.port || ""}
          onChange={e => onChange({ ...item, port: Number(e.target.value) })}/>
      </label>}
      {shared ? <p className="route-advice">Uses the primary provider’s key.</p> :
        <label><span className="route-key"><FiKey/>API key</span>
          <input type="password" maxLength={512} autoComplete="new-password" value={keys[item.provider] || ""}
            placeholder={saved ? "Saved · enter to replace" : item.provider === "local" ? "Optional" : "Enter provider key"}
            onChange={e => onKey(item.provider, e.target.value)}/>
          <small>{keys[item.provider] ? "New key entered" : saved ? config.own_keys?.includes(item.provider) ?
            "Agent key saved" : "Location key saved" : item.provider === "local" ? "Local endpoint" : "Key required"}</small>
        </label>}
    </> : <div className="route-empty"><FiGitBranch/><b>Fallback is off</b><small>Select a provider to add a backup model.</small></div>}
  </fieldset>;
}
