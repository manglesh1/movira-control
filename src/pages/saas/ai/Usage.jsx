import { ActivityList } from "./ActivityList";
import { column, timestamp } from "./historyColumns";
import AiSelect from "./AiSelect";
import { useConfirmAction } from "./useConfirmAction";
import { providers } from "./agentRegistry";
import UsageStatements from "./UsageStatements";
import { BalanceBar, UsageTrend } from "./UsageSummary";
import { useState } from "react";
import { useSelector } from "react-redux";
import { resolveApiBaseUrl } from "../../../api/resolveApiBaseUrl";
function tokenLine(input, output, total) {
  const format = value => value == null ? "unknown" : Number(value).toLocaleString();
  return `Input ${format(input)} · Output ${format(output)} · Total ${format(total)} tokens`;
}


function LocationBudget({ data, scope, refresh, onBusy, onDirty, busy, dirty }) {
  const ask = useConfirmAction();
  const token = useSelector(state => state.auth.token);
  const [limit, setLimit] = useState(String(data.shadow_quota.monthly_limit ?? ""));
  const [enforce, setEnforce] = useState(data.shadow_quota.mode === "enforce");
  const [editing, setEditing] = useState(false);
  const [revision] = useState(data.revision);
  const [error, setError] = useState("");
  const invalid = limit === "" ? enforce : !/^\d+$/.test(limit) || !Number.isSafeInteger(Number(limit));
  async function save(event) {
    event.preventDefault();
    if (invalid || busy || !editing) return;
    if (enforce && !await ask("Enforce " + Number(limit).toLocaleString() + " generation tokens per UTC month at " + scope.name + " (#" + scope.locationId + ")? Requests above the limit will be blocked.", "Enforce limit", "Cancel")) return;
    onBusy(true);
    setError("");
    try {
      const response = await fetch(resolveApiBaseUrl() + "/saas/agents/models/" + scope.locationId + "/quota?organizationId=" + scope.organizationId, {
        method: "PUT", credentials: "include",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ revision, enforce, monthly_limit: limit === "" ? null : Number(limit) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Unable to save the limit.");
      setEditing(false); onDirty(false);
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      onBusy(false);
    }
  }
  return <form className="mt-4 border-t border-(--stroke-soft) pt-4" onSubmit={save}>
    <h3>Gateway safety limit</h3>
    <p className="text-sm">Independent of the subscription allowance. Applies to all central generation at this location. Tests stay separate. Zero blocks all generation in enforcement mode.</p>
    <fieldset disabled={busy || (dirty && !editing)} className="mt-3 flex flex-wrap items-end gap-3">
      <label>Admission mode<AiSelect aria-label="Admission mode" value={enforce ? "enforce" : "shadow"}
        onChange={e => { setEnforce(e.target.value === "enforce"); setEditing(true); onDirty(true); }}>
        <option value="shadow">Monitor only</option><option value="enforce">Enforce limit</option>
      </AiSelect></label>
      <label>Monthly tokens<input className="mt-1 block rounded-lg border p-2" inputMode="numeric" placeholder="Default threshold"
        value={limit} onChange={e => { setLimit(e.target.value); setEditing(true); onDirty(true); }}/></label>
      <button className="a-btn a-btn--primary" disabled={!editing || invalid}>{busy ? "Saving…" : "Save budget"}</button>
      {editing && <button type="button" className="a-btn a-btn--ghost" onClick={() => {
        setLimit(String(data.shadow_quota.monthly_limit ?? "")); setEnforce(data.shadow_quota.mode === "enforce");
        setError(""); setEditing(false); onDirty(false); refresh();
      }}>Discard</button>}
    </fieldset>
    {invalid && <p role="alert">Enter a nonnegative whole number of tokens.</p>}
    {error && <p role="alert">{error}</p>}
  </form>;
}

export function ShadowQuota({ data, initialMonth, ...props }) {
  const balances = [data?.shadow_quota, data?.shadow_tests].filter(Boolean);
  if (!balances.length) return <section className="ai-box"><h3>Shadow quota</h3><p>Quota balances are unavailable from this gateway. Provider history is tracked separately.</p></section>;
  return <div className="uq-stack">
    {balances.length > 0 && <section className="ai-box space-y-2 text-sm">
      <h3 className="font-semibold">Token usage & limits</h3>
      <p>Measured this month (UTC) plus outstanding holds. No charges are collected.</p>
      <div className="uq-pair ac-grid">
        {balances.map(balance => <div key={String(balance.is_test)} className="uq-counter">
          <strong>{balance.is_test ? "Route tests" : "Generation"}</strong>
          <b>{balance.exposure_tokens.toLocaleString()} <small>tokens</small></b>
          <p>Measured {balance.measured_tokens.toLocaleString()} · Reserved {balance.active_tokens.toLocaleString()}</p>
          <BalanceBar used={balance.exposure_tokens} limit={balance.monthly_limit} title={balance.is_test ? "Route tests" : "Generation"}/>
          <p>Awaiting reconciliation {balance.pending_tokens.toLocaleString()} ({balance.pending_attempts} attempts)</p>
          <p>{balance.mode === "enforce" ? "Enforced limit " + balance.monthly_limit.toLocaleString() + " · " + Math.max(0, balance.monthly_limit - balance.exposure_tokens).toLocaleString() + " available" : balance.monthly_limit == null ? "Monitor only · No threshold" : "Monitor only · " + balance.monthly_limit.toLocaleString()}</p>
        </div>)}
      </div>
    </section>}
    {data.shadow_quota && <section className="ai-box"><LocationBudget key={data.revision} data={data} {...props}/></section>}
    <section className="ai-box">
      <UsageTrend statements={data.usage_statements}/>
      <UsageStatements initialMonth={initialMonth} statements={data.usage_statements}/>
    </section>
  </div>;
}

export function Attempts({scope}) {
  const columns = [
    timestamp,
    column("provider","Provider / model",row=><>{providers[row.provider] || row.provider}
      <small className="block">{row.model}</small></>,190),
    column("status","Outcome",row=><>{row.status} · {row.elapsed_ms} ms
      <small className="block">{row.staff_sample ? "Staff " + row.staff_sample + " shadow" : row.is_test ? "Test" : "Generation"} · {row.slot}</small></>),
    column("usage","Usage",row=><>{tokenLine(row.input_tokens,row.output_tokens,row.total_tokens)}
      {row.quota_status && <small className="block">{row.is_test ? "Test only / " : ""}{row.quota_status.replaceAll("_"," ")} · {row.total_tokens == null ? "Hold" : "Original estimate"} {row.reserved_tokens}
        {row.would_exceed && " · Would exceed limit"}{row.total_tokens > row.reserved_tokens && " · Above estimate"}
        {row.reconciled_at && " · Reconciled"}</small>}</>,240),
    column("request","Request / preview",row=><details>
      <summary>{row.job_id ? "Preview" : "Request"} · {(row.job_id || row.request_id).slice(0,8)}</summary>
      <div className="break-all">{row.request_id}
        {row.job_id && <p>Preview {row.job_id} · Attempt {row.job_attempt} · Generation {row.generation}</p>}
        <p>{row.group_measured} of {row.group_count} measured · {tokenLine(row.group_input,row.group_output,row.group_total)}</p>
      </div></details>,200)
  ];
  return <section className="ai-box">
    <p>Provider outcomes do not confirm approval. Review drafts in the owning application.</p>
    <ActivityList title="Provider attempts" scope={scope} kind="attempts" columns={columns} poll/>
  </section>;
}
