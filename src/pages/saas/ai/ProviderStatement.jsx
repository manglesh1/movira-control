import { useState } from "react";
import { useAiStatementMutation } from "../../../features/saas/moviraControlApi";

const header = "organization_id,location_id,month,provider,model,input_tokens,output_tokens,total_tokens,reference";
const counters = value => value ? [value.input, value.output, value.total].map(n => n ?? "?").join(" / ") : "Unknown";

export default function ProviderStatement({ scope, month, busy, dirty, refreshing, onBusy, onDirty, refresh }) {
  const [submit] = useAiStatementMutation();
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState(null);
  const [notice, notify] = useState("");
  const disabled = busy || refreshing || (dirty && !csv);
  function edit(value) {
    setPreview(null);
    notify("");
    setCsv(value);
    onDirty(!!value);
  }
  async function fileChanged(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    edit("");
    if (file.size > 32768) return notify("Choose a CSV up to 32 KiB.");
    onBusy(true);
    try { edit(await file.text()); }
    catch { notify("Could not read this file."); }
    finally { onBusy(false); }
  }
  async function send(action) {
    if (!csv || disabled || (action === "import" && !preview?.canImport)) return;
    onBusy(true);
    notify("");
    try {
      const result = await submit({ ...scope, month, action, body: { csv, digest: preview?.digest } }).unwrap();
      if (action === "preview") setPreview(result);
      else {
        edit("");
        const fresh = await refresh();
        notify("Imported " + result.imported + " comparison(s)." +
          (fresh.some(r => r.error) ? " Refresh to verify." : " Usage and rates are unchanged."));
      }
    } catch (error) {
      setPreview(null);
      notify(error.data?.message || "Statement unavailable. Check the period and try again.");
    } finally { onBusy(false); }
  }
  return <details className="border-t pt-3">
    <summary className="cursor-pointer font-semibold">Import provider statement · #{scope.locationId} · {month}</summary>
    <p className="my-2">Use independent, non-test UTC totals for organization #{scope.organizationId}, location #{scope.locationId}.
      One row per provider and model. Up to 100 rows or 32 KiB. Do not include API keys or guest details.</p>
    <a className="underline" href={"data:text/csv;charset=utf-8," + encodeURIComponent(header + "\r\n")}
      download={"provider-" + scope.locationId + "-" + month + ".csv"}>Download CSV template</a>
    <fieldset disabled={disabled} className="my-3 space-y-3">
      <label className="block">Statement file <input type="file" accept=".csv,text/csv" onChange={fileChanged}/></label>
      <label className="block">Statement CSV<textarea className="mt-1 w-full rounded-lg border p-2 font-mono text-xs"
        placeholder={header} rows={4} value={csv} maxLength={32768} onChange={e => edit(e.target.value)}/></label>
      <button className="a-btn a-btn--ghost" disabled={!csv} onClick={() => send("preview")}>Preview reconciliation</button>
      {csv && <button className="a-btn a-btn--ghost" onClick={() => edit("")}>Discard statement</button>}
      {preview && <>
        <p>Input / output / total tokens. Difference is reported total minus ledger total.</p>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr>{["Provider and model", "Ledger", "Reported", "Difference", "Result"].map(h => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{preview.rows.map(r => <tr key={JSON.stringify([r.provider, r.model])}>
            <td>{r.provider} · {r.model}<br/>{r.report.reference}</td><td>{counters(r.ledger)}</td>
            <td>{counters(r.report)}{r.previous && r.changed && <p>Replaces {counters(r.previous)} · {r.previous.reference}</p>}</td>
            <td>{r.delta ?? "Unknown"}</td><td>{r.comparison}</td>
          </tr>)}</tbody>
        </table></div>
        {!!preview.missing.length && <p>Omitted models stay unchanged · {preview.missing.map(r => r.provider + " / " + r.model).join(", ")}</p>}
        {preview.rows.some(r => !r.ledger) ? <p>Remove unrecognized models before importing.</p> :
          !preview.changes ? <p>No changes to import.</p> : <p>Confirm only verified provider evidence. Differences and incomplete usage still block closure. This never fills missing attempt counters or issues charges.</p>}
        <button className="a-btn a-btn--primary" disabled={!preview.canImport} onClick={() => send("import")}>
          Import {preview.changes} shadow comparison(s)</button>
      </>}
    </fieldset>
    {notice && <p role="status">{notice}</p>}
  </details>;
}
