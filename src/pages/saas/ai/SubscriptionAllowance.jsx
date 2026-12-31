import AiSelect from "./AiSelect";
import { useState } from "react";
import ShadowReconciliation from "./ShadowReconciliation";
import ShadowPricing from "./ShadowPricing";
import { BalanceBar } from "./UsageSummary";
import { useSaveAiAllowanceMutation } from "../../../features/saas/moviraControlApi";

const format = value => value == null ? "Unavailable" : value.toLocaleString();
const parse = text => text === "" ? null : Number(text);
const valid = text => text === "" || (/^\d+$/.test(text) && Number.isSafeInteger(Number(text)));

export default function SubscriptionAllowance({ query, scope, busy, onBusy, dirty, onDirty }) {
  const data = query.currentData;
  const [save] = useSaveAiAllowanceMutation();
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  if (!data) return <section className="ai-box">{query.isFetching ? "Loading subscription…" :
    <p role="alert">Subscription unavailable. Refresh to retry.</p>}</section>;

  const saved = { allowance: String(data.allowance ?? ""), limit: String(data.limit ?? ""),
    revision: data.revision, planKey: data.planKey, planId: data.planId, overage: data.overage,
    amount: "", reason: "", month: data.month };
  const fields = draft ?? saved;
  const allowance = parse(fields.allowance);
  const limit = parse(fields.limit);
  const adjusting = !!(fields.amount || fields.reason);
  const amount = Number(fields.amount);
  const badCredit = adjusting && (!fields.month || !/^-?\d+$/.test(fields.amount) ||
    !Number.isSafeInteger(amount) || !amount || amount + data.creditTokens < 0 ||
    fields.reason.trim().length < 3 || (allowance == null && amount + data.creditTokens !== 0));
  const invalid = badCredit || !valid(fields.allowance) || !valid(fields.limit) ||
    (limit !== null && (allowance === null || limit > allowance));
  const edit = key => event => {
    const next = { ...fields, id: fields.id ?? crypto.randomUUID(), [key]: event.target.value };
    const changed = Object.keys(saved).some(name => next[name] !== saved[name]);
    setDraft(changed ? next : null);
    setNotice("");
    setError("");
    onDirty(changed);
  };
  function discard() {
    setDraft(null);
    setError("");
    onDirty(false);
  }
  async function submit(event) {
    event.preventDefault();
    if (!draft || busy || invalid || data.blocked || query.isError) return;
    onBusy(true);
    setError("");
    try {
      const { revision, planKey, planId, overage, reason, month, id } = fields;
      const adjustment = adjusting ? { id, amount, reason, month } : null;
      await save({ ...scope, body: { revision, planKey, planId, allowance, limit, overage, adjustment } }).unwrap();
      discard();
      const refreshed = await query.refetch();
      setNotice(refreshed.error ? "Saved. Refresh to verify the new values." : "Shadow settings saved.");
    } catch (e) {
      setError(e.data?.message || "Unable to save. Discard changes and refresh to retry.");
    } finally {
      onBusy(false);
    }
  }
  return <div className="ai-subscription"><section className="ai-box ai-allowance space-y-3 text-sm">
    <div className="uq-header"><h3>Subscription allowance</h3><span className="uq-pill">Shadow billing</span></div>
    <p><strong>{data.plan}</strong> · {data.status} · {data.cycle} subscription · Shadow mode</p>
    <p>Shared across {data.locations === 1 ? "1 location" : data.locations + " locations"} in {scope.organization}. Monthly tokens reset in UTC. These settings never block requests or create charges.</p>
    {data.blocked && <p role="alert">Subscription unavailable · {data.blocked.replaceAll("_", " ")}</p>}
    {query.isError && <p role="alert">Could not refresh. Displayed values may be stale.</p>}
    <div className="uq-pair ac-grid">
      <div className="rounded-lg bg-(--surface-input) p-3 tabular-nums">
        <strong>Organization · #{scope.organizationId}</strong>
        {data.remaining != null && <BalanceBar used={data.tokens} limit={data.effective} title="Shared allowance used"/>}
        <b className="uq-number">{format(data.tokens)}</b><p>Measured tokens · {data.allowance == null ? "No allowance set" : format(data.allowance) + " included"}</p>
        {data.remaining != null && <p>{format(data.remaining)} remaining · {format(data.over)} above allowance</p>}
      </div>
      <div className="rounded-lg bg-(--surface-input) p-3 tabular-nums">
        <strong>{scope.name} · #{scope.locationId}</strong>
        {data.locationRemaining != null && <BalanceBar used={data.locationTokens} limit={data.limit} title="Location limit used"/>}
        <b className="uq-number">{format(data.locationTokens)}</b><p>Measured tokens · {data.limit == null ? "Shares organization balance" : format(data.limit) + " limit"}</p>
        {data.locationRemaining != null && <p>{format(data.locationRemaining)} available{data.locationOver != null && " · " + format(data.locationOver) + " above location limit"}</p>}
      </div>
    </div>
    {data.unknown == null ? <p role="status">Usage unavailable for one or more locations. Shared balance withheld.</p> :
      data.unknown > 0 && <p className="ai-incomplete" role="status">{data.unknown} incomplete attempts. Remaining balances are withheld until usage is known.</p>}
    <form onSubmit={submit}>
      <fieldset className="ac-grid ac-grid-three ac-fields" disabled={busy || query.isFetching || query.isError || !!data.blocked || (dirty && !draft)}>
        <label>Organization monthly allowance<input className="mt-1 block rounded-lg border p-2" inputMode="numeric"
          placeholder="Not configured" value={fields.allowance} onChange={edit("allowance")}/></label>
        <label>Location monthly limit<input className="mt-1 block rounded-lg border p-2" inputMode="numeric"
          placeholder="Share balance" value={fields.limit} onChange={edit("limit")}/></label>
        <label>Overage policy<AiSelect aria-label="Overage policy" value={fields.overage} onChange={edit("overage")}>
          <option value="monitor">Monitor only</option>
          <option value="review">Flag for review</option>
          <option value="cap">Simulate a hard cap</option>
        </AiSelect></label>
        <div className="uq-credit"><strong>Credit adjustment</strong><br/>Optional organization credit for this UTC month. Use a negative amount to reverse issued credits. Location limits stay unchanged.</div>
        <label>Token adjustment<input className="mt-1 block rounded-lg border p-2" placeholder="+ credit or − reversal"
          value={fields.amount} onChange={edit("amount")}/></label>
        <label className="grow">Adjustment reason<input className="mt-1 block w-full rounded-lg border p-2" maxLength={200}
          value={fields.reason} onChange={edit("reason")}/></label>
        <button className="a-btn a-btn--primary" disabled={!draft || invalid}>Save shadow settings</button>
      </fieldset>
      {draft && <button className="a-btn a-btn--ghost mt-2" type="button" disabled={busy} onClick={discard}>Discard changes</button>}
      <p className="mt-2">Leave the location limit blank to use the shared balance. Zero is an explicit limit.</p>
      {badCredit ? <p role="alert">Enter a nonzero whole adjustment and a reason. Set an allowance for credits. Reversals cannot exceed issued credits.</p> :
        invalid && <p role="alert">{!valid(fields.limit) || !valid(fields.allowance) ? "Enter whole, non-negative token counts." :
          allowance === null ? "Set an organization allowance before adding a location limit." :
          "The location limit cannot exceed the organization allowance."}</p>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </form>
    </section>
    <section className="ai-box"><ShadowPricing data={data} scope={scope} query={query} busy={busy} dirty={dirty} onBusy={onBusy} onDirty={onDirty}/>
    </section><section className="ai-box"><ShadowReconciliation data={data} scope={scope} disabled={dirty || busy || query.isFetching || query.isError}
      refresh={() => { setNotice(""); query.refetch(); }}/>
  </section></div>;
}
