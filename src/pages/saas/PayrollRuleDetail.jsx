import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { FiCheckCircle, FiEdit3, FiSave, FiX } from "react-icons/fi";
import PageLayout from "../../layouts/PageLayout";
import FormulaRuleSettings from "../../features/payrollRules/FormulaRuleSettings";
import { EARNING_TYPES } from "../../features/payrollRules/payFormula.js";
import {
  apiMessage, definitionLines, formatDay, formatWhen, localToday,
  useGetPayrollRegionQuery, useReviewPayrollRegionMutation, useSavePayrollRegionMutation,
} from "../../features/payrollRules/payrollRulesApi";
import "../../features/payrollRules/payrollRules.css";

// One country or province: what parks see, the editor, review, history and
// the parks on these rules. aeroSportsAdmin docs/ref-timesheet-formulas.md.

const panel = "rounded-xl border border-(--stroke-soft) bg-(--surface-panel) p-4";
const button = "inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-bold disabled:opacity-60";
const input = "min-h-10 rounded-lg border border-(--stroke-soft) bg-(--surface-input) px-3 text-sm";
const BLANK = {
  summary: ["Overtime: hours over 40 in the week.", "Regular: the rest of the week's hours."],
  lines: [{ name: "overtime_hours", expression: "max(week_hours - 40, 0)" }, { name: "regular_hours", expression: "week_hours - overtime_hours" }],
  extraLines: [],
};
const ACTIONS = { saved: "Saved", reviewed: "Reviewed", reset: "Location went back to Movira360 rules" };

const draftOf = (name, definition) => ({
  id: "draft", name: name || "", summary: definition?.summary || [],
  lines: (definition?.lines || []).map((line) => ({ ...line })),
  extraLines: (definition?.extraLines || []).map((line) => ({ ...line })),
});
const definitionOf = (draft) => ({ summary: draft.summary.map((line) => line.trim()).filter(Boolean), lines: draft.lines, extraLines: draft.extraLines });

function PlainRules({ rules }) {
  const extras = rules.definition?.extraLines || [];
  return (
    <div className="grid gap-2">
      <strong>{rules.name}</strong>
      {rules.definition?.summary?.length > 0 && <ul className="list-disc pl-5 text-sm">{rules.definition.summary.map((line) => <li key={line}>{line}</li>)}</ul>}
      {!extras.some((line) => line.type === "holiday_pay") && <p className="text-sm font-bold text-(--brand-warning)">Overtime only. Holiday pay not included.</p>}
      {extras.map((line) => (
        <div key={line.name} className="rounded-lg border border-(--stroke-soft) px-3 py-2 text-sm">
          <strong>{line.label}</strong>
          {line.required && <span className="ml-2 rounded-full bg-(--brand-danger-soft) px-2 py-0.5 text-xs font-bold text-(--brand-danger)">Required by law</span>}
          <span className="ml-2 text-xs text-(--text-muted)">{line.per === "week" ? "per week" : "per day"} · {line.kind === "amount" ? "amount" : `hours × rate × ${line.multiplier ?? 1}`}{line.type ? ` · ${EARNING_TYPES[line.type] || line.type}` : ""}</span>
          {line.description && <p className="mt-1 text-(--text-muted)">{line.description}</p>}
        </div>
      ))}
    </div>
  );
}

// Example weeks the rules must pass before they can be marked reviewed
// (aeroSportsAdmin services/workforce/payRuleExamples.js).
function ExampleWeeks({ examples }) {
  const ok = examples.passed === examples.total;
  return (
    <details className="mt-3 rounded-lg border border-(--stroke-soft) px-3 py-2 text-sm" open={!ok}>
      <summary className={`cursor-pointer font-bold ${ok ? "text-(--brand-success)" : "text-(--brand-danger)"}`}>Example weeks: {examples.passed} of {examples.total} pass</summary>
      <p className="mt-1 text-xs text-(--text-muted)">Paid at $20 an hour with 4% vacation pay. The payroll reviewer confirms these examples; the rules can't be marked reviewed until all of them pass.</p>
      <ul className="mt-2 grid gap-1">
        {examples.results.map((result) => (
          <li key={result.id} className={result.pass ? "" : "text-(--brand-danger)"}>
            {result.pass ? "✓" : "✗"} {result.label}{!result.pass && <span className="block pl-4 text-xs">{result.problems.join("; ")}</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}

// Two versions side by side; lines only in one of them are highlighted.
function Compare({ left, right }) {
  const a = definitionLines(left.name, left.definition);
  const b = definitionLines(right.name, right.definition);
  const column = (entry, lines, other) => (
    <div className="min-w-0">
      <p className="mb-1 text-xs font-bold">Version {entry.version} · {formatWhen(entry.changedAt)}</p>
      <ul className="grid gap-1 font-mono text-xs">
        {lines.map((line, index) => <li key={index} className={other.includes(line) ? "" : "rounded bg-(--brand-warning-soft) px-1"}>{line}</li>)}
      </ul>
    </div>
  );
  return <div className="grid gap-4 md:grid-cols-2">{column(left, a, b)}{column(right, b, a)}</div>;
}

export default function PayrollRuleDetail() {
  const { region: rawRegion } = useParams();
  const region = String(rawRegion || "").toUpperCase();
  const [search, setSearch] = useSearchParams();
  const from = (search.get("from") || "").toUpperCase();
  const { data, isLoading, isError, error, refetch } = useGetPayrollRegionQuery(region);
  const source = useGetPayrollRegionQuery(from, { skip: !from || from === region });
  const [save, saving] = useSavePayrollRegionMutation();
  const [review, reviewing] = useReviewPayrollRegionMutation();
  const [draft, setDraft] = useState(null);
  const [note, setNote] = useState("");
  const [reviewForm, setReviewForm] = useState(null);
  const [message, setMessage] = useState(null);
  const [compare, setCompare] = useState([]);

  const rules = data?.rules || null;
  const shown = rules || data?.fallback || null;
  const saves = useMemo(() => (data?.history || []).filter((entry) => entry.action === "saved" && entry.definition), [data]);

  // Open the editor straight away for "Add rules" (?edit=1), once the rules
  // to start from have loaded.
  useEffect(() => {
    if (search.get("edit") !== "1" || !data || draft || !data.canManage) return;
    if (from && from !== region && !source.data) return;
    const base = rules || (from && from !== region ? source.data?.rules : null);
    setDraft(draftOf(rules?.name || `${data.placeName || region} rules`, base?.definition || BLANK));
  }, [search, data, source.data, draft, rules, from, region]);

  const startEdit = (base) => { setMessage(null); setNote(""); setDraft(draftOf(rules?.name || `${data.placeName || region} rules`, base?.definition || BLANK)); };
  const cancelEdit = () => { setDraft(null); setNote(""); if (search.get("edit")) setSearch({}); };

  const submit = async (event) => {
    event.preventDefault();
    setMessage(null);
    try {
      await save({ region, name: draft.name, definition: definitionOf(draft), note }).unwrap();
      setDraft(null); setNote(""); setSearch({});
      setMessage({ text: "Saved. The rules need a new review before they are marked reviewed." });
    } catch (saveError) { setMessage({ error: true, text: apiMessage(saveError) }); }
  };

  const submitReview = async (event) => {
    event.preventDefault();
    setMessage(null);
    try {
      await review({ region, reviewedAt: reviewForm.date, note: reviewForm.note, ...(rules?.hasHolidayPay ? {} : { withoutHolidayPay: reviewForm.withoutHolidayPay === true }) }).unwrap();
      setReviewForm(null);
      setMessage({ text: "Marked as reviewed." });
    } catch (reviewError) { setMessage({ error: true, text: apiMessage(reviewError) }); }
  };

  const toggleCompare = (id) => setCompare((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current.slice(-1), id]));
  const compared = compare.map((id) => saves.find((entry) => entry.id === id)).filter(Boolean).sort((x, y) => new Date(x.changedAt) - new Date(y.changedAt));

  const heading = data ? `${data.placeName || region} payroll rules` : "Payroll rules";
  return (
    <PageLayout heading={heading} sectionKicker="Platform configuration"
      breadcrumb={[{ label: "Movira Control", link: "/movira-control/parks" }, { label: "Payroll rules", link: "/movira-control/payroll-rules" }, { label: region }]}>
      <div className="payroll-rules grid gap-4">
        {isLoading && <p>Loading…</p>}
        {isError && <p role="alert" className="text-(--brand-danger)">{apiMessage(error)} <button type="button" className="underline" onClick={refetch}>Try again</button></p>}
        {message && <p role={message.error ? "alert" : "status"} className={message.error ? "text-(--brand-danger)" : "text-(--brand-success)"}>{message.text}</p>}

        {data && !draft && (
          <section className={panel} aria-labelledby="rules-seen">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 id="rules-seen" className="text-base font-bold">What parks see</h2>
              {rules && (
                <span className="text-xs text-(--text-muted)">
                  {region} · version {rules.version} · {rules.reviewedAt ? `reviewed ${formatDay(rules.reviewedAt)}${rules.reviewedBy ? ` by ${rules.reviewedBy}` : ""}` : "needs review"}
                </span>
              )}
            </div>
            {rules?.reviewNote && <p className="mb-3 text-xs text-(--text-muted)">Review note: {rules.reviewNote}</p>}
            {!rules && data.fallback && <p className="mb-3 text-sm text-(--brand-warning)">There are no {data.placeName || region} rules yet, so parks here use the {data.fallback.region} rules below.</p>}
            {!rules && !data.fallback && <p className="text-sm text-(--brand-warning)">There are no rules for {data.placeName || region}, and none for its country. Parks here can only use their own overtime thresholds.</p>}
            {shown && <PlainRules rules={shown} />}
            {rules?.examples && <ExampleWeeks examples={rules.examples} />}
            {data.canManage && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className={`${button} bg-(--brand-primary) text-white`} onClick={() => startEdit(rules || data.fallback)}>
                  <FiEdit3 aria-hidden /> {rules ? "Edit these rules" : data.fallback ? `Create ${data.placeName || region} rules from ${data.fallback.region}` : `Create ${data.placeName || region} rules`}
                </button>
                {rules && !reviewForm && <button type="button" className={`${button} border border-(--stroke-soft)`} onClick={() => setReviewForm({ date: localToday(), note: "" })}><FiCheckCircle aria-hidden /> Mark as reviewed</button>}
              </div>
            )}
            {reviewForm && (
              <form onSubmit={submitReview} className="mt-4 grid gap-3 rounded-lg border border-(--stroke-soft) p-3">
                <p className="text-sm">Record that a payroll professional checked version {rules.version} of these rules.</p>
                <label className="grid gap-1 text-xs font-bold">Reviewed on <input type="date" className={`${input} w-48`} value={reviewForm.date} max={localToday()} onChange={(event) => setReviewForm({ ...reviewForm, date: event.target.value })} required /></label>
                <label className="grid gap-1 text-xs font-bold">Who checked it, and against what
                  <textarea className={`${input} min-h-20 py-2`} maxLength={480} value={reviewForm.note} onChange={(event) => setReviewForm({ ...reviewForm, note: event.target.value })} required
                    placeholder="For example: Checked by Jane Doe (payroll provider X) against the Ontario ESA overtime and public holiday guides." />
                </label>
                {!rules.hasHolidayPay && <label className="flex items-start gap-2 text-xs text-(--brand-warning)"><input type="checkbox" checked={reviewForm.withoutHolidayPay === true} onChange={(event) => setReviewForm({ ...reviewForm, withoutHolidayPay: event.target.checked })} required />
                  These rules have no holiday pay line. I confirm they are reviewed without holiday pay, and the note says why.</label>}
                {rules.examples && rules.examples.passed < rules.examples.total && <p className="text-xs text-(--brand-danger)">These rules don't pass all example weeks yet, so they can't be marked reviewed.</p>}
                <div className="flex gap-2">
                  <button type="submit" disabled={reviewing.isLoading} className={`${button} bg-(--brand-primary) text-white`}><FiCheckCircle aria-hidden /> {reviewing.isLoading ? "Saving…" : "Mark as reviewed"}</button>
                  <button type="button" className={`${button} border border-(--stroke-soft)`} onClick={() => setReviewForm(null)}>Cancel</button>
                </div>
              </form>
            )}
          </section>
        )}

        {draft && (
          <form onSubmit={submit} className={`${panel} grid gap-3`} aria-label="Edit rules">
            <h2 className="text-base font-bold">{rules ? `Edit ${rules.name} (version ${rules.version} → ${Number(rules.version) + 1})` : `New rules for ${data?.placeName || region}`}</h2>
            <p className="text-sm text-(--text-muted)">Saving makes a new version for every park on these rules (parks with their own copy keep it). The rules then need a new review.</p>
            <FormulaRuleSettings set={draft} onChange={setDraft} />
            <label className="grid gap-1 text-xs font-bold">What changed and why (kept in the history)
              <input className={input} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} required placeholder="For example: Overtime after 44 hours, per ESA section 22" />
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={saving.isLoading} className={`${button} bg-(--brand-primary) text-white`}><FiSave aria-hidden /> {saving.isLoading ? "Saving…" : "Save rules"}</button>
              <button type="button" className={`${button} border border-(--stroke-soft)`} onClick={cancelEdit}><FiX aria-hidden /> Cancel</button>
            </div>
          </form>
        )}

        {data && (
          <section className={panel} aria-labelledby="rules-parks">
            <h2 id="rules-parks" className="mb-2 text-base font-bold">Parks</h2>
            {!data.parks.length ? <p className="text-sm text-(--text-muted)">No parks use these rules.</p> : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-(--text-muted)"><tr><th className="py-1 pr-3">Park</th><th className="py-1">Rules it runs</th></tr></thead>
                <tbody>
                  {data.parks.map((park) => (
                    <tr key={park.locationId} className="border-t border-(--stroke-soft)">
                      <td className="py-2 pr-3"><Link className="underline" to={`/movira-control/parks/${park.locationId}`}>{park.name}</Link></td>
                      <td className="py-2">
                        {park.ownCopy
                          ? <>Its own copy "{park.ownCopy.name}" (version {park.ownCopy.version}{park.ownCopy.basedOnVersion ? `, made from ${park.ownCopy.basedOnVersion}` : ""}){rules && !park.ownCopy.current && <span className="ml-1 text-xs text-(--brand-warning)">made from an older version</span>}</>
                          : rules ? "These rules" : data.fallback ? `${data.fallback.region} rules` : "No rules"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="mt-2 text-xs text-(--text-muted)">Whether a park calculates overtime with these rules or its own thresholds is chosen in its Staff settings.</p>
          </section>
        )}

        {data && rules && (
          <section className={panel} aria-labelledby="rules-history">
            <h2 id="rules-history" className="mb-2 text-base font-bold">History</h2>
            <p className="mb-2 text-xs text-(--text-muted)">Tick two saved versions to compare them.</p>
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-(--text-muted)"><tr><th className="py-1 pr-2"><span className="sr-only">Compare</span></th><th className="py-1 pr-3">When</th><th className="py-1 pr-3">What</th><th className="py-1 pr-3">Version</th><th className="py-1 pr-3">Who</th><th className="py-1">Note</th></tr></thead>
              <tbody>
                {data.history.map((entry) => (
                  <tr key={entry.id} className="border-t border-(--stroke-soft) align-top">
                    <td className="py-2 pr-2">{entry.action === "saved" && entry.definition && <input type="checkbox" aria-label={`Compare version ${entry.version}`} checked={compare.includes(entry.id)} onChange={() => toggleCompare(entry.id)} />}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{formatWhen(entry.changedAt)}</td>
                    <td className="py-2 pr-3">{ACTIONS[entry.action] || entry.action}</td>
                    <td className="py-2 pr-3">{entry.version}</td>
                    <td className="py-2 pr-3">{entry.changedBy || "—"}</td>
                    <td className="py-2">{entry.note || ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {compared.length === 2 && <div className="mt-4"><Compare left={compared[0]} right={compared[1]} /></div>}
          </section>
        )}
      </div>
    </PageLayout>
  );
}
