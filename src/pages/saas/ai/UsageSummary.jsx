import { FiActivity, FiAlertCircle, FiCheckCircle, FiLayers, FiMapPin } from "react-icons/fi";

const count = n => n == null ? "—" : n.toLocaleString();
const label = text => String(text ?? "Unavailable").replaceAll("_", " ");

export function BalanceBar({ used, limit, title }) {
  if (used == null || limit == null || limit <= 0) return null;
  const percent = used / limit * 100;
  return <div className="uq-meter">
    <div className="uq-track" role="meter" aria-label={title} aria-valuemin={0}
      aria-valuemax={limit} aria-valuenow={Math.min(used, limit)}
      aria-valuetext={count(used) + " of " + count(limit)}>
      <i style={{ width: Math.min(100, percent) + "%" }}/>
    </div>
    <span>{percent > 0 && percent < 0.1 ? "<0.1" : +percent.toFixed(1)}%</span>
  </div>;
}

export function UsageSummary({ data, scope }) {
  const selected = data.breakdown.find(row => String(row.locationId) === String(scope.locationId));
  const ready = data.reconciliation === "matched" && data.unknown === 0 && data.over != null;
  const remaining = ready ? Math.max(0, data.effective - data.tokens) : null;
  return <>
    <div className="uq-stats">
      <article>
        <h4><FiLayers/>Organization tokens</h4>
        <b>{count(data.tokens)}</b>
        <small>{data.breakdown.length} {data.breakdown.length === 1 ? "location" : "locations"} · {count(data.attempts)} provider attempts</small>
      </article>
      <article>
        <h4><FiMapPin/>{scope.name}</h4>
        <b>{count(selected?.usage?.tokens)}</b>
        <small>{!selected ? "Outside this period" : !selected.usage ? "Usage unavailable" :
          selected.limit == null ? "Shared allowance" : count(selected.limit) + " location limit"}</small>
      </article>
      <article>
        <h4><FiActivity/>Organization balance</h4>
        <b>{count(remaining)}</b>
        <small>{data.effective == null ? "No allowance set" : !ready ? "Pending reconciliation" :
          data.over > 0 ? count(data.over) + " over allowance" : "Tokens remaining"}</small>
      </article>
      <article data-warning={data.unknown > 0}>
        <h4>{data.unknown === 0 ? <FiCheckCircle/> : <FiAlertCircle/>}Incomplete attempts</h4>
        <b>{count(data.unknown)}</b>
        <small>Ledger · {label(data.reconciliation)}</small>
      </article>
    </div>
    <div className="uq-allocation">
      <div><strong>Monthly allowance</strong><small>{data.effective == null ? "No allowance was configured for this period." :
        "Included " + count(data.terms.allowance) + " · Net credits " + count(data.credits) + " · Overage " + count(data.over)}</small></div>
      {data.effective == null ? <div><strong>Usage recorded only</strong><small>Review the plan in Subscription &amp; pricing. Shadow billing creates no charges.</small></div> :
      <div><strong>{count(data.tokens)} / {count(data.effective)} tokens</strong>
        {ready && <BalanceBar used={data.tokens} limit={data.effective} title="Organization allowance used"/>}
        <small>{label(data.decision)}</small>
      </div>}
    </div>
    <div className="uq-locations">
      <h3>Usage by location</h3>
      {!data.breakdown.length && <p>No locations in this billing period.</p>}
      {data.breakdown.map(item => <section key={item.locationId}>
        <div className="uq-location">
          <strong>{item === selected ? scope.name + " · " : ""}#{item.locationId}</strong>
          <span>{count(item.usage?.attempts)} attempts · {count(item.usage?.tokens)} tokens</span>
        </div>
        {item.pricing.rows.length ? <div className="uq-scroll"><table>
          <thead><tr>{["Provider", "Model", "Tokens", "Statement", "Estimate"].map(name =>
            <th key={name} scope="col">{name}</th>)}</tr></thead>
          <tbody>{item.pricing.rows.map(r => <tr key={JSON.stringify([r.provider, r.model])}>
            <td>{r.provider}</td><td>{r.model}</td><td>{count(r.total_tokens)}</td>
            <td><span className="uq-pill" data-ok={r.comparison === "matched"}>{label(r.comparison)}</span></td>
            <td>{r.estimate == null ? "Unpriced" : r.rate.currency + " " + r.estimate}</td>
          </tr>)}</tbody>
        </table></div> : <p>{item.usage ? "No provider activity recorded." : "Location ledger unavailable."}</p>}
      </section>)}
    </div>
    {!!data.blockers.length && <aside className="uq-notes">
      <strong><FiAlertCircle/>Before closing this period</strong>
      <ul>{data.blockers.map(reason => <li key={reason}>{reason}</li>)}</ul>
    </aside>}
  </>;
}

export function UsageTrend({ statements }) {
  const months = [...(statements || [])].sort((a,b) => a.month.localeCompare(b.month)).slice(-6);
  if (months.length < 2) return null;
  const max = Math.max(1, ...months.map(row => row.tokens ?? 0));
  return <section className="uq-trend"><h3>Monthly tokens</h3>
    <small>Location usage · UTC · Excludes route tests</small>
    {months.map(row => <div key={row.month}>
      <span>{row.month}</span>
      <div className="uq-track"><i style={{width: (row.tokens ?? 0) / max * 100 + "%"}}/></div>
      <strong>{count(row.tokens)}{row.unknown > 0 && " · partial"}</strong>
    </div>)}
  </section>;
}
