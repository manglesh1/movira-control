import AiSelect from "./AiSelect";
import { FiDownload, FiRefreshCw, FiShield } from "react-icons/fi";
import { UsageSummary } from "./UsageSummary";
import ProviderStatement from "./ProviderStatement";
import { useState } from "react";
import { useCloseAiPeriodMutation, useGetAiPeriodQuery } from "../../../features/saas/moviraControlApi";
import ShadowPricing from "./ShadowPricing";
import { comparePeriod } from "./periodComparison";

const count = n => n == null ? "Unavailable" : n.toLocaleString();

function download({ snapshot, digest, closed_at, actor_id }, comparison) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(comparison ?? { snapshot, digest, closed_at, actor_id }, null, 2)],
    { type: "application/json" }));
  const kind = comparison ? "comparison" : closed_at ? "closed" : "preview";
  link.download = `shadow-${snapshot.organizationId}-${snapshot.month}-${kind}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function ClosedReview({ record }) {
  const comparison = comparePeriod(record);
  if (!comparison) return <p role="alert">Live comparison unavailable. Reconcile to retry.</p>;
  const { check, rows, live } = comparison;
  return <div className="space-y-2">
    {check === "unavailable" && <p role="alert">Some ledgers are unavailable. Missing values appear as —.</p>}
    {check === "changed" && <p role="alert">{rows.length === 1 && rows[0].delta.every(n => n === 0)
      ? "Evidence changed while attempt and token totals stayed the same. Review the comparison file."
      : "Live evidence changed. Review the differences below. Missing values appear as —."} The snapshot is unchanged.</p>}
    <div className="overflow-x-auto">
      <table className="w-full text-right tabular-nums">
        <caption className="text-left">Attempts / known tokens · Organization and changed rows</caption>
        <thead><tr><th className="text-left">Scope</th><th>Locked</th><th>Live</th><th>Change</th></tr></thead>
        <tbody>{rows.map(({ label, frozen, current, delta }) => <tr key={label} className="border-t">
          <th scope="row" className="py-2 text-left">{label}</th>
          {[frozen, current, delta].map((pair, i) => <td key={i} className="whitespace-nowrap pl-3">
            {pair.map(n => n == null ? "—" : (i === 2 && n > 0 ? "+" : "") + count(n)).join(" / ")}
          </td>)}
        </tr>)}</tbody>
      </table>
    </div>
    {live.blockers.map(reason => <p key={reason}>{reason}</p>)}
    <button className="a-btn a-btn--ghost" onClick={() => download(record, comparison)}>Download comparison</button>
  </div>;
}

export default function BillingPeriods(props) {
  const { scope, busy, dirty, onBusy } = props;
  const now = new Date();
  const current = now.toISOString().slice(0, 7);
  const months = Array.from({ length: (now.getUTCFullYear() - 2000) * 12 + now.getUTCMonth() + 1 },
    (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  const [month, select] = useState(props.initialMonth || current);
  const [notice, notify] = useState("");
  const [confirm, setConfirm] = useState(null);
  const query = useGetAiPeriodQuery({ ...scope, month, recheck: 1 }, { skip: !month, refetchOnMountOrArgChange: true });
  const [close] = useCloseAiPeriodMutation();
  const record = !query.isError && query.currentData;
  const data = record?.snapshot;
  const locked = !!record?.closed_at;
  const disabled = busy || dirty || query.isFetching;
  async function submit() {
    if (disabled || confirm !== record.digest || locked || data.blockers.length) return;
    onBusy(true);
    try {
      await close({ ...scope, month, digest: confirm }).unwrap();
      notify("Shadow period closed. No charges issued.");
    } catch (e) {
      notify(e.data?.message || "Could not confirm closure. Check the saved status.");
    } finally {
      setConfirm(null);
      await query.refetch();
      onBusy(false);
    }
  }
  return <section className="ai-box space-y-3 text-sm">
    <div className="uq-header">
      <div><h3>{scope.organization} <span className="uq-pill" data-ok="true"><FiShield/>Shadow billing</span></h3>
        <small>Organization #{scope.organizationId} · All locations · UTC · Test requests excluded</small>
      </div>
      <div className="uq-actions">
        <AiSelect aria-label="Billing month" disabled={disabled} value={month}
          onChange={e => { select(e.target.value); setConfirm(null); notify(""); }}>
          {months.map(value => <option key={value} value={value}>{new Date(value + "-01T00:00:00Z").toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" })}</option>)}
        </AiSelect>
        <button className="a-btn a-btn--ghost" disabled={disabled || !month}
          onClick={() => { setConfirm(null); notify(""); query.refetch(); }}><FiRefreshCw/>Reconcile period</button>
        {data && <button className="a-btn a-btn--ghost" onClick={() => download(record)}><FiDownload/>Download {locked ? "snapshot" : "preview"}</button>}
      </div>
    </div>
    {query.isFetching && <p role="status">Checking location ledgers…</p>}
    {query.isError && <p role="alert">{query.error?.data?.message || "Period unavailable. Reconcile to retry."}</p>}
    {data && <>
      <UsageSummary data={data} scope={scope}/>
      <div className="uq-location"><h3>Period review</h3>
        <span className="uq-pill">{locked ? "Closed and locked" : data.blockers.length ? "Open" : "Ready to close"}</span>
      </div>
      {data.attempts === 0 && <p>No recorded activity. This internal check does not attest to provider statements.</p>}

      {locked ? <>
        <p>Closed by #{record.actor_id} on {record.closed_at} · Live comparison {record.check}</p>
        <p className="break-all">SHA-256 {record.digest}</p>
        {!query.isFetching && <ClosedReview record={record}/>}
      </> : <>
        <ProviderStatement key={month} {...props} month={month} refreshing={query.isFetching}
          refresh={() => { setConfirm(null); return Promise.all([query.refetch(), props.refreshAllowance()]); }}/>
        {month < current && data.breakdown.some(r => r.locationId === scope.locationId && r.pricing.rows.length > 0) &&
          <details><summary>Review rates and reports for #{scope.locationId} · {month}</summary>
            <ShadowPricing key={month} {...props} scope={{ ...scope, period: month }} data={data} query={query}/>
          </details>}
        {confirm === record.digest ? <div className="space-y-2">
          <p>This permanently locks {month} for organization #{data.organizationId}. No invoices or charges will be created.</p>
          <button className="a-btn a-btn--primary" disabled={disabled} onClick={submit}>Confirm shadow closure</button>
          <button className="a-btn a-btn--ghost" disabled={busy} onClick={() => setConfirm(null)}>Cancel</button>
        </div> : <button className="a-btn a-btn--primary" disabled={disabled || !!data.blockers.length}
          onClick={() => setConfirm(record.digest)}>Close shadow period</button>}
      </>}
    </>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
