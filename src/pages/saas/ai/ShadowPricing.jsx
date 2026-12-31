import AiSelect from "./AiSelect";
import { useState } from "react";
import { useSaveAiPricingMutation } from "../../../features/saas/moviraControlApi";

const label = row => row.provider + " · " + row.model;
const number = n => n == null ? "Unknown" : n.toLocaleString();
const inputClass = "mt-1 block w-full rounded-lg border p-2";

export default function ShadowPricing({ data, scope, query, busy, dirty, onBusy, onDirty }) {
  const item = data.breakdown.find(row => row.locationId === scope.locationId);
  const [selection, select] = useState("");
  const [draft, setDraft] = useState(null);
  const [notice, notify] = useState("");
  const [save] = useSaveAiPricingMutation();
  const pricing = item?.pricing;
  if (!pricing?.rows.length) return <p>No provider usage available for pricing this month.</p>;
  const row = pricing.rows.find(r => label(r) === selection) ?? pricing.rows[0];
  const gaps = (item.usage.incomplete_attempts ?? []).filter(g => g.provider === row.provider && g.model === row.model);
  const values = draft ?? {
    revision: pricing.revision, month: data.month, provider: row.provider, model: row.model,
    currency: row.rate?.currency ?? "USD", input: row.rate?.input ?? "", output: row.rate?.output ?? "",
    reportedInput: String(row.report?.input ?? ""), reportedOutput: String(row.report?.output ?? ""),
    reportedTotal: String(row.report?.total ?? ""), reference: row.report?.reference ?? "",
  };
  const edit = key => e => {
    setDraft({ ...values, [key]: e.target.value });
    onDirty(true);
    notify("");
  };
  const hasRate = !!(values.input || values.output);
  const counters = [values.reportedInput, values.reportedOutput, values.reportedTotal];
  const hasReport = !!values.reference || counters.some(Boolean);
  const invalidRate = hasRate && ![values.input, values.output].every(v => /^(0|[1-9]\d{0,5})(\.\d{1,6})?$/.test(v));
  const invalidReport = hasReport && (values.reference.trim().length < 3 ||
    !counters.every(v => /^\d+$/.test(v) && Number.isSafeInteger(Number(v))));
  function discard() { setDraft(null); onDirty(false); notify(""); }
  async function submit(e) {
    e.preventDefault();
    if (!draft || busy || invalidRate || invalidReport || data.blocked || query.isError) return;
    const { revision, month, provider, model, currency, input, output, reference } = values;
    const rate = hasRate ? { currency, input, output } : null;
    const report = hasReport ? { input: Number(counters[0]), output: Number(counters[1]), total: Number(counters[2]), reference } : null;
    onBusy(true);
    try {
      await save({ ...scope, body: { revision, month, provider, model, rate, report } }).unwrap();
      discard();
      const refreshed = await query.refetch();
      notify(refreshed.error ? "Saved. Refresh to verify." : "Shadow pricing saved.");
    } catch (error) { notify(error.data?.message || "Could not save pricing. Discard and refresh."); }
    finally { onBusy(false); }
  }
  return <section className="space-y-3 ac-pricing">
    <h3>Provider pricing · {scope.name} · {data.month} UTC</h3>
    <p>Shadow estimates for this month only. Rates apply to all measured input and output tokens for the selected model. No payments or credits are issued.</p>
    <p>Priced subtotal · {pricing.subtotals.map(s => s.currency + " " + s.amount).join(" · ") || "Unavailable"} · {pricing.excluded} unpriced models</p>
    <label className="block">Provider and model<AiSelect aria-label="Provider and model" value={label(row)} disabled={busy || dirty}
      onChange={e => { select(e.target.value); notify(""); }}>
      {pricing.rows.map(r => <option key={label(r)}>{label(r)}</option>)}
    </AiSelect></label>
    <p>{row.attempts} attempts · Input {number(row.input_tokens)} · Output {number(row.output_tokens)} · Total {number(row.total_tokens)}</p>
    <p>Model estimate · {row.estimate == null ? "Unavailable" : row.rate.currency + " " + row.estimate} · Provider comparison · {row.comparison}</p>
    {row.unknown > 0 && <details><summary>Incomplete provider attempts ({row.unknown})</summary>
      <p>Latest 100 gaps across this location. Only confirmed provider records can resolve missing usage.</p>
      {gaps.map(g => <p className="break-all py-1" key={g.request_id + g.slot}>
        {new Date(g.at).toISOString()} · {g.status} · {g.slot} · {g.request_id} · {g.reserved ? "Reserved" : "No reservation"}
        {g.job_id && " · Preview " + g.job_id + " · Generation " + g.generation}
      </p>)}
    </details>}
    <form onSubmit={submit}>
      <fieldset className="ac-grid ac-grid-three ac-fields" disabled={busy || query.isFetching || query.isError || !!data.blocked || (dirty && !draft)}>
        <label>Currency<AiSelect aria-label="Currency" value={values.currency} onChange={edit("currency")}><option>USD</option><option>CAD</option></AiSelect></label>
        {[["input","Input per million"],["output","Output per million"]].map(([key,title]) =>
          <label key={key}>{title}<input className={inputClass} inputMode="decimal" value={values[key]} onChange={edit(key)}/></label>)}
        <p className="ac-wide">Optional provider report · Enter independently reported counts for this location, month and model, excluding tests. This comparison never overwrites recorded usage.</p>
        {["Input","Output","Total"].map(name => <label key={name}>Reported {name.toLowerCase()}<input className={inputClass}
          inputMode="numeric" value={values["reported"+name]} onChange={edit("reported"+name)}/></label>)}
        <label className="ac-double">Report reference<input maxLength={120} className={inputClass} value={values.reference} onChange={edit("reference")}/></label>
        <button className="a-btn a-btn--primary self-end" disabled={!draft || invalidRate || invalidReport}>Save shadow pricing</button>
      </fieldset>
      {draft && <button type="button" className="a-btn a-btn--ghost mt-2" disabled={busy} onClick={discard}>Discard pricing changes</button>}
      <p className="mt-2">Use up to six decimal places. Clear both rates to remove pricing. Clear all report fields to remove a comparison.</p>
      {invalidRate && <p role="alert">Enter both nonnegative rates, including zero when applicable.</p>}
      {invalidReport && <p role="alert">Enter all three whole counts and a report reference.</p>}
      {notice && <p role="status">{notice}</p>}
    </form>
  </section>;
}
