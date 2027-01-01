import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import PageLayout from "../../layouts/PageLayout";
import { apiMessage, formatDay, formatWhen } from "../../features/payrollRules/payrollRulesApi";
import {
  useGetCalendarPushQuery, usePushCalendarMutation, useGetComparisonRegionQuery, useGetComparisonRegionsQuery, useRemoveComparisonDateMutation, useSaveComparisonDateMutation,
} from "../../features/comparisonCalendar/comparisonCalendarApi";

// movira-control → Holiday calendar: holidays, school breaks and PA days per
// country, province and city. Edits are a draft; "Push" gives a year to the
// parks, which set their opening hours on the dates and compare like days.
// aeroSportsAdmin docs/ref-comparison-calendar.md.

const breadcrumb = [{ label: "Movira Control", link: "/movira-control/parks" }, { label: "Holiday calendar" }];
const cell = "px-3 py-2 align-top";
const input = "min-h-10 rounded-lg border border-(--stroke-soft) bg-(--surface-input) px-3";
const button = "min-h-10 rounded-lg border border-(--stroke-soft) px-3 text-sm font-bold";
const KINDS = { holiday: "Holiday", event: "Event", break: "School break", pa_day: "PA day" };
const LEVELS = { country: "", province: "– ", city: "–– " };
const datesOf = (row) => (!row ? "—" : (row.notObserved ?? row.not_observed) ? "Not used"
  : row.startDate === row.endDate ? formatDay(row.startDate) : `${formatDay(row.startDate)} – ${formatDay(row.endDate)}`);

// What a push of the year changes, and the push itself.
function PushPanel({ year }) {
  const { currentData: plan, isError, error, refetch } = useGetCalendarPushQuery({ year }, { refetchOnMountOrArgChange: true });
  const [push, pushing] = usePushCalendarMutation();
  const [message, setMessage] = useState("");
  const parksText = (count) => `${count} ${count === 1 ? "park" : "parks"}`;
  const daysText = (count) => `${count} ${count === 1 ? "day" : "days"}`;
  const copies = plan?.hours?.days ? `Last year's opening hours will be copied to ${daysText(plan.hours.days)} in ${parksText(plan.hours.parks)}.` : "";
  const send = async () => {
    if (!window.confirm(`Push the ${year} calendar to all parks? ${plan.parks ? `Managers of ${parksText(plan.parks)} will be notified.` : "Nobody will be notified: only past dates change."}${copies ? ` ${copies}` : ""}`)) return;
    setMessage("");
    try {
      const result = await push({ year, version: plan.version }).unwrap();
      setMessage(`Pushed ${result.changes} ${result.changes === 1 ? "date" : "dates"}. ${parksText(result.notified)} notified.${result.notified < result.parks ? ` ${parksText(result.parks - result.notified)} could not be notified.` : ""}${result.hours ? ` Last year's hours copied to ${daysText(result.hours)}.` : ""}${result.slotsFailed?.length ? ` Booking times could not be updated for park ${result.slotsFailed.join(", ")}: save its special days again.` : ""}`);
    } catch (failure) { setMessage(apiMessage(failure)); refetch(); }
  };
  if (isError) return <p role="alert" className="text-(--brand-danger)">{apiMessage(error)} <button type="button" className="underline" onClick={refetch}>Try again</button></p>;
  if (!plan) return null;
  const count = plan.changes.length;
  return (
    <section aria-label={`Push ${year}`} className="grid gap-2 rounded-xl border border-(--stroke-soft) bg-(--surface-panel) px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p><strong>{!count ? `Parks have the ${year} calendar.` : plan.live ? `${count} ${count === 1 ? "change" : "changes"} in ${year} not pushed to parks yet.` : `The ${year} calendar has not been pushed to parks yet.`}</strong>
          {plan.lastPush && <span className="text-(--text-muted)"> Last pushed {formatWhen(plan.lastPush.pushedAt)}{plan.lastPush.pushedBy ? ` by ${plan.lastPush.pushedBy}` : ""}.</span>}</p>
        {count > 0 && <button type="button" disabled={pushing.isLoading} onClick={send} className="min-h-10 rounded-lg bg-(--brand-primary) px-4 font-bold text-white">{pushing.isLoading ? "Pushing…" : `Push ${year} to parks`}</button>}
      </div>
      {message && <p role="status">{message}</p>}
      {count > 0 && copies && <p>{copies} Days a park already set are not changed; other days use its regular hours.</p>}
      {count > 0 && <details><summary className="cursor-pointer font-bold">What changes · {plan.parks ? `${parksText(plan.parks)} will be notified` : "no park will be notified"}</summary>
        <ul className="mt-2 grid gap-1">{plan.changes.map((change) => <li key={`${change.region}-${change.eventKey}`}>{change.regionName} · {(change.after || change.before).name}: {change.before ? `${datesOf(change.before)} → ` : ""}{change.after ? datesOf(change.after) : "removed"}</li>)}</ul></details>}
    </section>
  );
}

export default function ComparisonCalendar() {
  const [params, setParams] = useSearchParams();
  const region = params.get("region") || "CA";
  const year = Number(params.get("year")) || new Date().getFullYear();
  const [draft, setDraft] = useState(null);
  const [message, setMessage] = useState("");
  const list = useGetComparisonRegionsQuery();
  const { currentData: data, isError, error, refetch } = useGetComparisonRegionQuery({ region, year });
  const [save, saving] = useSaveComparisonDateMutation();
  const [remove, removing] = useRemoveComparisonDateMutation();
  const regions = list.data?.regions || [];
  const go = (next) => { setDraft(null); setMessage(""); setParams({ region, year: String(year), ...next }); };
  const run = async (action) => {
    setMessage("");
    try { await action.unwrap(); setDraft(null); setMessage("Saved."); } catch (failure) { setMessage(apiMessage(failure)); }
  };
  const set = (values) => setDraft((current) => ({ ...current, ...values }));
  const edit = (row) => setDraft({ eventKey: row.eventKey, name: row.name, kind: row.kind, startDate: row.startDate || "", endDate: row.endDate || "", notObserved: row.notObserved });

  return (
    <PageLayout heading="Holiday calendar" sectionKicker="Platform configuration" breadcrumb={breadcrumb}>
      <div className="grid gap-4">
        <p className="rounded-xl border border-(--stroke-soft) bg-(--surface-panel) px-4 py-3 text-sm text-(--text-base)">
          Country dates apply first, then province, then city. Add PA days per city. Parks see a year&apos;s dates after you push it: managers get a notification and can change their opening hours under Special Days &amp; Closures. Reports use the same dates to compare like days. Pay and ticket prices are not affected.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-xs font-bold">Place
            <select className={input} value={region} onChange={(event) => go({ region: event.target.value })}>
              {!regions.some((row) => row.region === region) && <option value={region}>{region}</option>}
              {regions.map((row) => <option key={row.region} value={row.region}>{LEVELS[row.level]}{row.name} ({row.parks} {row.parks === 1 ? "park" : "parks"})</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-bold">Year
            <input className={`${input} w-28`} type="number" min="2000" max="2100" value={year} onChange={(event) => /^\d{4}$/.test(event.target.value) && go({ year: event.target.value })} />
          </label>
          <button type="button" className={button} onClick={() => setDraft({ eventKey: "", name: "", kind: region.includes(":") ? "pa_day" : "break", ...(region.includes(":") ? { name: "PA Day" } : {}), startDate: "", endDate: "", notObserved: false })}>Add dates</button>
        </div>
        {(isError || list.isError) && <p role="alert" className="text-(--brand-danger)">{apiMessage(error || list.error)} <button type="button" className="underline" onClick={() => { refetch(); list.refetch(); }}>Try again</button></p>}
        {message && <p role="status" className="text-sm">{message}</p>}
        {draft && (
          <form className="flex flex-wrap items-end gap-3 rounded-xl border border-(--stroke-soft) bg-(--surface-panel) p-4" onSubmit={(event) => { event.preventDefault(); run(save({ region, year, ...draft, endDate: draft.kind === "pa_day" ? draft.startDate : draft.endDate, eventKey: draft.eventKey || undefined })); }}>
            <label className="grid gap-1 text-xs font-bold">Name<input className={input} required maxLength={80} value={draft.name} onChange={(event) => set({ name: event.target.value })} /></label>
            <label className="grid gap-1 text-xs font-bold">Type<select className={input} value={draft.kind} onChange={(event) => set({ kind: event.target.value })}>{Object.entries(KINDS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
            {!draft.notObserved && <>
              <label className="grid gap-1 text-xs font-bold">{draft.kind === "pa_day" ? "Date" : "From"}<input className={input} type="date" required value={draft.startDate} onChange={(event) => set({ startDate: event.target.value, endDate: draft.kind === "pa_day" || draft.endDate < event.target.value ? event.target.value : draft.endDate })} /></label>
              {draft.kind !== "pa_day" && <label className="grid gap-1 text-xs font-bold">To<input className={input} type="date" required min={draft.startDate} value={draft.endDate} onChange={(event) => set({ endDate: event.target.value })} /></label>}
            </>}
            {draft.eventKey && region.includes("-") && <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={draft.notObserved} onChange={(event) => set({ notObserved: event.target.checked })} />Not used in {data?.name || region}</label>}
            <button type="submit" disabled={saving.isLoading} className="min-h-10 rounded-lg bg-(--brand-primary) px-4 font-bold text-white">Save for {data?.name || region}</button>
            <button type="button" className={button} onClick={() => setDraft(null)}>Cancel</button>
          </form>
        )}
        <PushPanel key={year} year={year} />
        {!data && !isError && <p>Loading dates…</p>}
        {data && (
          <div className="overflow-x-auto rounded-xl border border-(--stroke-soft) bg-(--surface-panel)">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs uppercase text-(--text-muted)"><tr><th className={cell}>Name</th><th className={cell}>Type</th><th className={cell}>{year}</th><th className={cell}>Set for</th><th className={cell}><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {data.events.map((row) => (
                  <tr key={row.eventKey} className="border-t border-(--stroke-soft)">
                    <th scope="row" className={cell}>{row.name}</th><td className={cell}>{KINDS[row.kind]}</td><td className={cell}>{datesOf(row)}</td>
                    <td className={cell}>{row.setFor}{!row.pushed && <em className="ml-2 text-xs text-(--text-muted)">Not pushed</em>}</td>
                    <td className={`${cell} whitespace-nowrap`}>
                      <button type="button" className="font-bold underline" onClick={() => edit(row)}>Change</button>
                      {row.own && <button type="button" className="ml-3 underline" disabled={removing.isLoading} onClick={() => window.confirm(`Remove ${row.name} ${year} for ${data.name}?`) && run(remove({ region, eventKey: row.eventKey, year }))}>Remove</button>}
                    </td>
                  </tr>
                ))}
                {!data.events.length && <tr><td colSpan={5} className={cell}>No dates for {year} yet.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        {data?.changes.length > 0 && (
          <details className="text-sm"><summary className="cursor-pointer font-bold">Recent changes</summary>
            <ul className="mt-2 grid gap-1">{data.changes.map((change) => <li key={`${change.createdAt}-${change.subject}`}>{formatWhen(change.createdAt)} · {change.changedBy || "Unknown"} · {(change.after || change.before)?.name}: {datesOf(change.before)} → {change.after ? datesOf(change.after) : "removed"}</li>)}</ul>
          </details>
        )}
      </div>
    </PageLayout>
  );
}
