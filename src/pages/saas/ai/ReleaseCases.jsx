import { useState } from "react";
import { useLazyStaffReviewsQuery, useCollectAgentFeedbackMutation, useReviewStaffAnswerMutation } from "../../../features/saas/moviraControlApi";
import cases from "./releaseCases.json";

const tag = "L6 synthetic preview v1";

export default function ReleaseCases({ scope, busy, dirty, onBusy, refresh }) {
  const [list] = useLazyStaffReviewsQuery();
  const [collect] = useCollectAgentFeedbackMutation();
  const [approve] = useReviewStaffAnswerMutation();
  const [message, setMessage] = useState("");
  async function install() {
    onBusy(true);
    let count = 0;
    try {
      const { rows } = await list({ ...scope, search: tag, offset: 0 }).unwrap();
      for (const item of cases) {
        const { agent, question, expected } = item;
        const existing = rows.find(r => r.agent === agent && r.comment === tag);
        if (existing && (existing.question !== question || existing.correction !== expected ||
          existing.source_ref !== "live-replay" || !["approved","unreviewed"].includes(existing.review_status))) {
          setMessage("Review the existing " + agent + " case before continuing.");
          return;
        }
        if (existing?.review_status === "approved") continue;
        const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(
          [tag, scope.organizationId, scope.locationId, agent].join("/")));
        const hex = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,"0")).join("");
        const id = existing?.request_id || [hex.slice(0,8),hex.slice(8,12),"4"+hex.slice(13,16),
          "8"+hex.slice(17,20),hex.slice(20,32)].join("-");
        if (!existing) await collect({ ...scope, agent, request_id:id, question, answer:"Synthetic test fixture, no original response",
          correction:expected, comment:tag, source_ref:"live-replay", positive:false }).unwrap();
        await approve({ ...scope, request_id:id, version:existing?.review_version ?? 0,
          category:"other", status:"approved", correction:expected, note:tag }).unwrap();
        count++;
      }
      setMessage(count + " new approvals. All five cases ready for replay.");
    } catch (error) {
      setMessage(count + " approved. " + (error.data?.message || "Check access and retry."));
    } finally { onBusy(false); refresh(); }
  }
  return <details>
    <summary>Release test cases · Location #{scope.locationId}</summary>
    <p>Review these synthetic inputs and expected outputs. Approval saves test cases only. Existing decisions are preserved.</p>
    {cases.map(item => <details key={item.agent}><summary>{item.agent} · {item.expected}</summary>
      <code style={{overflowWrap:"anywhere"}}>{item.question}</code></details>)}
    <button type="button" className="a-btn a-btn--ghost" disabled={busy || dirty} onClick={install}>Approve five synthetic cases</button>
    <span role="status">{message}</span>
  </details>;
}
