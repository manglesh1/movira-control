import { downloadStatement } from "./shadowExport";

export default function ShadowReconciliation({ data, scope, disabled, refresh }) {
  return <section className="space-y-2 border-t border-(--stroke-soft) pt-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3>Shadow reconciliation · {data.month || "Month unavailable"}</h3>
      <div className="flex gap-2">
        <button type="button" className="a-btn a-btn--ghost" disabled={disabled} onClick={refresh}>Reconcile usage</button>
        <button type="button" className="a-btn a-btn--ghost" disabled={disabled || !data.month}
          onClick={() => downloadStatement(scope, data)}>Export shadow CSV</button>
      </div>
    </div>
    <p>Ledger status · <strong>{data.reconciliation}</strong> · {data.decision}</p>
    <p>Net organization credits · {data.creditTokens.toLocaleString()} tokens
      {data.effective != null && " · Adjusted allowance " + data.effective.toLocaleString()}</p>
    {data.breakdown.map(({ locationId, usage }) => <p key={locationId}>
      Location #{locationId} · {usage ? <>{usage.attempts} attempts · {usage.tokens.toLocaleString()} statement tokens · {usage.ledger.tokens.toLocaleString()} ledger tokens · {usage.reconciliation}</> : "Unavailable"}
    </p>)}
    <p>CSV includes all locations in this organization for the displayed UTC month. Incomplete usage stays pending. No charges are posted.</p>
    {data.credits.length > 0 && <details><summary>Credit history ({data.credits.length})</summary>
      <ul>{data.credits.slice().reverse().map(row => <li key={row.id} className="break-words py-1">
        {row.amount > 0 ? "+" : ""}{row.amount.toLocaleString()} tokens · {row.reason} · #{row.locationId} · User #{row.actorUserId} · {new Date(row.at).toLocaleString()}
      </li>)}</ul>
    </details>}
  </section>;
}
