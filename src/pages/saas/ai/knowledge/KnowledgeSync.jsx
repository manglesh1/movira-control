import { useState } from "react";
import { FiRefreshCw } from "react-icons/fi";
import { useKnowledgeSyncQuery, useReindexKnowledgeMutation } from "./knowledgeApi";

const label = agent => agent === "guest" ? "Guest AI" : "Movira AI";
const date = value => value ? new Date(value).toLocaleString() : "—";

export default function KnowledgeSync({ scope, dirty, busy, onBusy }) {
  const [confirm, setConfirm] = useState(null);
  const [error, setError] = useState("");
  const { organizationId, locationId } = scope;
  const args = { organizationId, locationId };
  const query = useKnowledgeSyncQuery(args, {
    pollingInterval: 30000, refetchOnMountOrArgChange: true,
    skipPollingIfUnfocused: true,
  });
  const [reindex] = useReindexKnowledgeMutation();
  const data = query.isError ? null : query.currentData;
  const disabled = busy || dirty;
  async function submit() {
    if (disabled || !data?.agents.some(row => row.agent === confirm && row.can_reindex)) return;
    onBusy(true);
    setError("");
    try {
      await reindex({ organizationId, locationId, agent: confirm }).unwrap();
    } catch (e) {
      setError(e.data?.message || "Could not confirm the request. Refresh before retrying.");
    } finally {
      setConfirm(null);
      await query.refetch();
      onBusy(false);
    }
  }
  return <section className="ai-box ai-sync space-y-3 text-sm">
    <div className="ai-title">
      <div><h3>Knowledge sync</h3>
        <p>{scope.name} · #{locationId}{data?.interval ? ` · Sync on publication / safety check every ${data.interval % 3600 === 0 ? data.interval / 3600 + " hours" : data.interval + " seconds"}` : ""}</p>
      </div>
      <button className="a-btn a-btn--ghost" disabled={query.isFetching} onClick={() => query.refetch()}>
        <FiRefreshCw/> Refresh status
      </button>
    </div>
    {data?.embedding_usage && <section className="kb-usage">
      <h4>Embedding usage <small>This month (UTC)</small></h4>
      <dl>{[["Measured tokens", "tokens"], ["Provider attempts", "attempts"], ["Missing usage", "incomplete"]].map(([title,key]) =>
        <div key={key}><dt>{title}</dt><dd>{data.embedding_usage[key]?.toLocaleString() ?? "Unknown"}</dd></div>)}</dl>
      <p>Includes indexing and searches. Reusing an embedding costs no additional tokens.</p>
    </section>}
    {query.isLoading && <p role="status">Loading sync status…</p>}
    {(query.isError || error) && <p role="alert">{error || query.error?.data?.message || "Sync status unavailable."}</p>}
    {data?.agents.map(row => {
      const unavailable = ["Not provisioned", "Disabled"].includes(row.status);
      return <div className="ac-sync-row kb-sync-card" key={row.agent}>
        <div className="min-w-36 flex-1"><strong>{label(row.agent)}</strong>
          {row.shared_help && <div className="text-xs text-slate-600">Shared software help · {row.index_owner ? "Index owner" : "Read only"}</div>}
          <div className="uq-pill" data-ok={row.status === "Checked"}>{row.status}</div>
        </div>
        {unavailable ? <p className="flex-[3]">{row.status === "Disabled" ? "Automatic sync is disabled." :
          row.agent === "staff" ? "Staff execution access is required. Shadow access cannot reindex." : "Guest indexing access is required."}</p> :
          <div className="flex-[3] min-w-52">
            <div>Last success · {date(row.succeeded_at)}</div>
            <div>Last reindex attempt · {date(row.last_manual_at)}</div>
            {row.failure ? <p role="alert">Check failed ({row.failure}). Review the source and model route before retrying.</p>
              : row.status === "Checked" && <small>{row.updated_count === 0 ? "No new embeddings needed" : `${row.updated_count} passages updated`}</small>}
          </div>}
        <button className="a-btn a-btn--ghost" disabled={disabled || !row.can_reindex}
          onClick={() => { setError(""); setConfirm(row.agent); }}>{row.shared_help && !row.index_owner ? "Verify" : "Reindex"} {label(row.agent)}</button>
      </div>;
    })}
    {confirm && <div className="rounded-lg border p-3 space-y-2">
      {data?.agents.some(r => r.agent === confirm && r.shared_help) ? <>
        <strong>Check shared Movira software help?</strong>
        <p>{data.agents.find(r => r.agent === confirm)?.index_owner
          ? "Missing passages will be embedded once for all authorized locations using this location’s model route and token allowance."
          : "This checks access and completeness only. No embeddings will be generated."}</p>
      </> : <>
      <strong>Reindex {label(confirm)} at {scope.name} (#{locationId})?</strong>
      <p>Check published sources and rebuild missing passages. Existing vectors are reused. New embeddings consume tokens. Drafts stay unchanged.</p></>}
      <div className="flex gap-2"><button className="a-btn a-btn--primary" disabled={disabled || !data?.agents.some(r => r.agent === confirm && r.can_reindex)} onClick={submit}>Confirm</button>
        <button className="a-btn a-btn--ghost" disabled={busy} onClick={() => setConfirm(null)}>Cancel</button></div>
    </div>}
  </section>;
}
