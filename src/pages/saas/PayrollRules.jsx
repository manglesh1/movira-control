import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FiPlus } from "react-icons/fi";
import PageLayout from "../../layouts/PageLayout";
import { apiMessage, formatDay, useGetPayrollRulesQuery } from "../../features/payrollRules/payrollRulesApi";

// movira-control → Payroll rules: Movira360's overtime and holiday rules for
// every country and province, and the parks that use them.
// aeroSportsAdmin docs/ref-timesheet-formulas.md.

const breadcrumb = [{ label: "Movira Control", link: "/movira-control/parks" }, { label: "Payroll rules" }];
const cell = "px-3 py-2 align-top";

function ReviewBadge({ row }) {
  if (!row.hasRules) return <span className="text-(--text-muted)">—</span>;
  return row.reviewedAt
    ? <span className="rounded-full bg-(--brand-success-soft) px-2 py-0.5 text-xs font-bold text-(--brand-success)">Reviewed {formatDay(row.reviewedAt)}{row.reviewedBy ? ` by ${row.reviewedBy}` : ""}</span>
    : <span className="rounded-full bg-(--brand-warning-soft) px-2 py-0.5 text-xs font-bold text-(--brand-warning)">Needs review</span>;
}

export default function PayrollRules() {
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch } = useGetPayrollRulesQuery();
  const [newRegion, setNewRegion] = useState("");
  const [startFrom, setStartFrom] = useState("");
  const regions = data?.regions || [];
  const withRules = regions.filter((row) => row.hasRules);
  const regionName = (code) => regions.find((row) => row.region === code)?.placeName || code;

  const addRules = (event) => {
    event.preventDefault();
    const code = newRegion.trim().toUpperCase();
    if (!/^[A-Z]{2}(-[A-Z]{2,3})?$/.test(code)) return;
    navigate(`/movira-control/payroll-rules/${code}?edit=1${startFrom ? `&from=${startFrom}` : ""}`);
  };

  return (
    <PageLayout heading="Payroll rules" sectionKicker="Platform configuration" breadcrumb={breadcrumb}>
      <div className="grid gap-4">
        <p className="rounded-xl border border-(--stroke-soft) bg-(--surface-panel) px-4 py-3 text-sm text-(--text-base)">
          Overtime and holiday rules Movira360 sets up for each country and province. A park uses its own copy if it made one, otherwise its province's rules, otherwise its country's rules. Parks see these rules in plain words and can switch extra lines on or off. A changed rule set needs a new review.
        </p>
        {isLoading && <p>Loading payroll rules…</p>}
        {isError && <p role="alert" className="text-(--brand-danger)">{apiMessage(error)} <button type="button" className="underline" onClick={refetch}>Try again</button></p>}
        {data && (
          <div className="overflow-x-auto rounded-xl border border-(--stroke-soft) bg-(--surface-panel)">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs uppercase text-(--text-muted)">
                <tr><th className={cell}>Place</th><th className={cell}>Rules</th><th className={cell}>Review</th><th className={cell}>Parks on these rules</th><th className={cell}>Parks with their own copy</th></tr>
              </thead>
              {data.countries.map((country) => (
                <tbody key={country.country}>
                  <tr className="border-t border-(--stroke-soft) bg-(--surface-panel-strong)"><th colSpan={5} className={`${cell} text-xs uppercase tracking-wide`}>{country.name}</th></tr>
                  {regions.filter((row) => row.country === country.country).map((row) => (
                    <tr key={row.region} className="border-t border-(--stroke-soft)">
                      <td className={cell}>
                        <Link className="font-bold underline" to={`/movira-control/payroll-rules/${row.region}`}>{row.placeName || row.region}</Link>
                        <span className="ml-2 text-xs text-(--text-muted)">{row.region}{row.level === "country" ? " · country" : ""}</span>
                      </td>
                      <td className={cell}>
                        {row.hasRules
                          ? <>{row.name} <span className="text-xs text-(--text-muted)">version {row.version}</span>{!row.hasHolidayPay && <span className="block text-xs text-(--brand-warning)">Overtime only. Holiday pay not included.</span>}</>
                          : <span className="text-(--text-muted)">No rules{row.fallbackRegion ? ` · uses ${regionName(row.fallbackRegion)} rules` : " · parks here have no rules"}</span>}
                      </td>
                      <td className={cell}><ReviewBadge row={row} /></td>
                      <td className={cell}>{row.parkCount}</td>
                      <td className={cell}>{row.copyCount}{row.outdatedCopyCount > 0 && <span className="ml-1 text-xs text-(--brand-warning)">({row.outdatedCopyCount} made from an older version)</span>}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
              {!regions.length && <tbody><tr><td colSpan={5} className={cell}>No rules yet.</td></tr></tbody>}
            </table>
          </div>
        )}
        {data?.parksWithoutPlace?.length > 0 && (
          <p className="text-sm text-(--brand-warning)">
            {data.parksWithoutPlace.length} park{data.parksWithoutPlace.length === 1 ? " has" : "s have"} no country in their address, so no rules apply: {data.parksWithoutPlace.map((park) => park.name).join(", ")}.
          </p>
        )}
        {data?.canManage && (
          <form onSubmit={addRules} className="flex flex-wrap items-end gap-3 rounded-xl border border-(--stroke-soft) bg-(--surface-panel) p-4">
            <label className="grid gap-1 text-xs font-bold">Country or province code
              <input className="min-h-10 w-40 rounded-lg border border-(--stroke-soft) bg-(--surface-input) px-3 uppercase" value={newRegion} onChange={(event) => setNewRegion(event.target.value)} placeholder="CA-NS" pattern="[A-Za-z]{2}(-[A-Za-z]{2,3})?" required />
            </label>
            <label className="grid gap-1 text-xs font-bold">Start from
              <select className="min-h-10 rounded-lg border border-(--stroke-soft) bg-(--surface-input) px-3" value={startFrom} onChange={(event) => setStartFrom(event.target.value)}>
                <option value="">Blank rules</option>
                {withRules.map((row) => <option key={row.region} value={row.region}>{row.placeName || row.region} (version {row.version})</option>)}
              </select>
            </label>
            <button type="submit" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-(--brand-primary) px-4 font-bold text-white"><FiPlus aria-hidden /> Add rules</button>
            <p className="basis-full text-xs text-(--text-muted)">Use ISO codes: a country such as CA or US, or a province or state such as CA-NS or US-CA. Nothing is saved until you save the rules.</p>
          </form>
        )}
      </div>
    </PageLayout>
  );
}
