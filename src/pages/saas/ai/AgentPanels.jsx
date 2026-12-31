import { createElement } from "react";
import { FiArrowRight } from "react-icons/fi";
import AgentDetail from "./routing/AgentDetail";
import { agents } from "./agentRegistry";

export function Requests({ operations, loading, summary = false }) {
  const totals = summary && operations?.length ? ["count", "measured_runs", "input_tokens", "output_tokens"].map(key =>
    operations.every(row => row[key] != null) ? operations.reduce((sum,row) => sum + Number(row[key]), 0).toLocaleString() : null
  ) : null;
  return <section className="ai-box"><h3>Business requests</h3>
    {!operations ? <p>{loading ? "Loading usage…" : "Usage unavailable for this location. Check the scoped overview reader."}</p> :
      !operations.length ? <p className="uq-empty">No business requests recorded for this location yet.</p> :
        <>
          <p>Requests at this location. Token totals include only measured runs.</p>
          {totals && <div className="uq-stats mt-4">{["Total requests","Measured runs","Input tokens","Output tokens"].map((label,i) =>
            <article key={label}><h4>{label}</h4><b>{totals[i] ?? "Unavailable"}</b></article>)}</div>}
          <div className="uq-scroll mt-4 uq-requests"><table>
            <thead><tr>{["Source", "Operation", "Requests", "Measured runs", "Input tokens", "Output tokens"].map(name =>
              <th scope="col" key={name}>{name}</th>)}</tr></thead>
            <tbody>{operations.map(row => <tr key={row.source + "." + row.operation}>
              <td className="capitalize">{row.source?.replaceAll("_", " ") || "—"}</td>
              <td className="capitalize">{row.source === "staff_scheduling" ? "Scheduling draft previews" : row.operation.replaceAll("_", " ")}</td>
              <td><strong>{row.count.toLocaleString()}</strong></td>
              <td>{row.measured_runs == null ? "Unavailable" : row.measured_runs + " of " + row.count}</td>
              <td>{row.measured_runs > 0 ? row.input_tokens?.toLocaleString() ?? "—" : "—"}</td>
              <td>{row.measured_runs > 0 ? row.output_tokens?.toLocaleString() ?? "—" : "—"}</td>
            </tr>)}</tbody>
          </table></div>
        </>}
  </section>;
}

export function AgentPanel(props) {
  const item = agents.find(a => a.id === props.agent);
  return <AgentDetail {...props}>
    {item.ledger && <Requests operations={props.operations?.filter(r => r.source === item.ledger)}/>}
  </AgentDetail>;
}

export function Knowledge({ go, setAgent }) {
  return <section className="ai-box"><h3>Knowledge sources by agent</h3>
    <p>Open an agent to review its data sources and access rules.</p>
    <div className="kb-agents">{agents.map(({ id, name, knowledge, icon: Icon }) => <button key={id} className="ai-row" onClick={() => { setAgent(id); go("Agents"); }}>
      <span className="ai-icon">{createElement(Icon)}</span><span className="grow"><b>{name}</b><small>{knowledge}</small></span><FiArrowRight/>
    </button>)}</div>
  </section>;
}
