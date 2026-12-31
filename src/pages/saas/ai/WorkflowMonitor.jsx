import { ActivityList } from "./ActivityList";
import { column, timestamp } from "./historyColumns";
import AiSelect from "./AiSelect";
import { useState } from "react";

import { moviraControlApi } from "../../../features/saas/moviraControlApi";

export default function WorkflowMonitor({ scope }) {
  const [stop, {isLoading}] = moviraControlApi.useCancelWorkflowMutation();
  const [confirm,setConfirm] = useState("");
  const [message,setMessage] = useState("");
  async function cancel({id,annual,created_at}) {
    const result = await stop({organizationId:scope.organizationId,locationId:scope.locationId,id,annual,created_at});
    setConfirm("");
    setMessage(result.error ? "Could not cancel. Check the latest status." : "Workflow cancelled. Recorded usage is retained.");
    setRevision(value => value + 1);
  }
  const [filter, setFilter] = useState("");
  const [revision,setRevision] = useState(0);
  const columns = [
    timestamp,
    column("tool","Workflow",row=><>{row.tool?.replaceAll("_"," ").replaceAll(".", " / ")}
      <small className="block" title={row.id}>{row.id.slice(0,8)}</small></>,225),
    column("state","Status",row=><span className="ac-state" data-state={row.state}>{row.state}</span>,110),
    column("steps","Steps",row=>row.done + " / " + row.steps,80),
    column("attempts","Attempts",row=>row.attempts,95),
    column("tokens","Tokens",row=><>{row.total_tokens.toLocaleString()}
      <small className="block">{row.input_tokens} in · {row.output_tokens} out</small>
      {row.incomplete > 0 && <strong className="block text-amber-700">{row.incomplete} incomplete</strong>}</>,175),
    column("action","Action",row=>["running","resumable","queued"].includes(row.state) && (confirm===row.id+row.created_at ?
            <><button disabled={isLoading} onClick={()=>cancel(row)}>Confirm cancellation</button>
            <button disabled={isLoading} onClick={()=>setConfirm("")}>Keep running</button></> :
            <button className="a-btn a-btn--ghost" disabled={isLoading} onClick={()=>{setMessage("");setConfirm(row.id+row.created_at);}}>Cancel</button>))
  ];
  return <section className="ai-box ac-jobs">
    <p>The first page refreshes every 30 seconds. Tokens include retries and fallback.</p>
    {message && <p role="status">{message}</p>}
    <ActivityList key={filter+revision} title="Workflow activity" scope={scope} kind="workflows" state={filter}
      columns={columns} poll controls={
      <AiSelect aria-label="Filter workflow status" value={filter} onChange={e => {setConfirm(""); setFilter(e.target.value);}}>
        <option value="">All statuses</option>
        {["queued","running","resumable","completed","cancelled","failed","expired"].map(state =>
          <option key={state} value={state}>{state}</option>)}
      </AiSelect>
      }/>
  </section>;
}
