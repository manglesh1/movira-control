import AiSelect from "./AiSelect";
import { useState } from "react";

const count = value => value == null ? "Unknown" : value.toLocaleString();

export default function UsageStatements({ statements, initialMonth }) {
  const [month, setMonth] = useState(initialMonth || "");
  const period = statements?.find(item => item.month === month) ?? statements?.[0];
  if (!period) return null;

  return <section className="mt-4 space-y-3 border-t border-current/10 pt-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">Monthly usage statement</h3>
      <label>Month (UTC) <AiSelect aria-label="Month (UTC)" value={period.month}
        onChange={event => setMonth(event.target.value)}>
        {statements.map(item => <option key={item.month}>{item.month}</option>)}
      </AiSelect></label>
    </div>
    <p>Monitor only. Includes every recorded provider attempt, including retries and fallback. Route tests are excluded.</p>
    {period.attempts === 0 ? <p>No generation attempts recorded for this month.</p> : <>
      <p className="font-semibold tabular-nums">{count(period.tokens)} measured tokens · {count(period.attempts)} attempts</p>
      {period.unknown > 0 && <p role="status">{count(period.unknown)} attempts have incomplete counters. Totals include only known values and may change after reconciliation.</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-right tabular-nums" aria-label="Provider usage by model">
          <thead><tr>{["Provider / model", "Attempts", "Fallback", "Input", "Output", "Total", "Incomplete"].map(label =>
            <th className="px-2 py-2 first:text-left" scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{period.rows.map(row => <tr className="border-t border-current/10" key={JSON.stringify([row.provider,row.model])}>
            <th scope="row" className="px-2 py-2 text-left font-medium">{row.provider} · {row.model}</th>
            {[row.attempts,row.fallbacks,row.input_tokens,row.output_tokens,row.total_tokens,row.unknown].map((value,i) =>
              <td key={i} className="px-2 py-2">{count(value)}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </>}
  </section>;
}
