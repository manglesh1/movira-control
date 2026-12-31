import { useState } from "react";
import { useSaveRequestLimitsMutation } from "../../../features/saas/moviraControlApi";

const labels = {
  daily: "Daily per user", monthly: "Monthly per location", messages: "Chat messages",
  reports: "Reporting API", tools: "Workflow tools and formatting", history: "History and feedback",
  previews: "New Year previews",
};

export default function RequestLimits({ scope, query, onDirty, onBusy }) {
  const [save, { isLoading }] = useSaveRequestLimitsMutation();
  const [edit, setEdit] = useState(null);
  const [notice, setNotice] = useState("");
  const data = query.currentData;
  if (!data) return <p role="status">{query.isError ? "Unable to load limits. Refresh to retry." : "Loading limits…"}</p>;
  const values = edit?.values ?? data.values;
  const changed = Object.keys(labels).some(key => Number(values[key]) !== data.values[key]);
  function update(next) {
    const dirty = Object.keys(labels).some(key => Number(next[key]) !== data.values[key]);
    setEdit(dirty ? { revision: edit?.revision ?? data.revision, values: next } : null);
    onDirty(dirty);
    setNotice("");
  }
  function field(key) {
    return <label key={key}>{labels[key]}
      <input className="mt-1 block w-full rounded-lg border p-2" type="number" min="1" max="2147483647" required
        value={values[key]} onChange={e => update({ ...values, [key]: e.target.value })}/>
    </label>;
  }
  async function submit(event) {
    event.preventDefault();
    if (!changed || isLoading) return;
    onBusy(true);
    try {
      const numbers = Object.fromEntries(Object.entries(values).map(([k,v]) => [k, Number(v)]));
      await save({ ...scope, revision: edit.revision, values: numbers }).unwrap();
      setEdit(null);
      onDirty(false);
      const result = await query.refetch();
      setNotice(result.error ? "Saved. Refresh to reload limits." : "Request limits saved.");
    } catch (error) {
      setNotice(error.data?.message || "Unable to save limits. Check your access and try again.");
    } finally { onBusy(false); }
  }
  return <form className="ai-box text-sm" onSubmit={submit}>
    <fieldset disabled={isLoading || query.isFetching} className="space-y-4">
      <h3 className="font-semibold">Movira AI help</h3>
      <p>Help checks provider-backed requests across locations for each user and separately for this location. Counts reset at midnight UTC daily or on the first of the month.</p>
      <div className="uq-pair ac-grid">{["daily","monthly"].map(field)}</div>
      <h3 className="font-semibold">Requests per user per minute</h3>
      <p>New Year previews also count toward the reporting limit. Saving does not reset usage.</p>
      <div className="uq-pair ac-grid">{["messages","reports","tools","history","previews"].map(field)}</div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="a-btn a-btn--ghost" onClick={() => update(data.defaults)}>Use defaults</button>
        <button type="button" className="a-btn a-btn--ghost" disabled={!changed} onClick={() => update(data.values)}>Discard changes</button>
        <button className="a-btn a-btn--primary" disabled={!changed}>{isLoading ? "Saving…" : "Save limits"}</button>
        <span role="status">{notice}</span>
      </div>
    </fieldset>
  </form>;
}
