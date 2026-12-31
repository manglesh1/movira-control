import { FiInbox, FiBarChart2, FiDatabase, FiCheckSquare, FiPlus } from "react-icons/fi";
import AeroDataGrid from "../../../components/aero/AeroDataGrid";
import { column } from "./historyColumns";
import { useConfirmAction } from "./useConfirmAction";
import ReleaseCases from "./ReleaseCases";
import AiSelect from "./AiSelect";
import { useState } from "react";
import { FiRefreshCw, FiSearch, FiThumbsDown, FiThumbsUp } from "react-icons/fi";
import { useLazyStaffReviewsQuery, useReplayFeedbackMutation, useCollectAgentFeedbackMutation, useReviewStaffAnswerMutation, useStaffReviewsQuery } from "../../../features/saas/moviraControlApi";
import "./staffReviews.css";

const categories = { intent: "Misunderstood question", dates: "Dates or comparison", figures: "Incorrect figures",
  knowledge: "Incorrect guidance", incomplete: "Incomplete answer", other: "Other" };
const statuses = { unreviewed: "Unreviewed", correct: "Verified correct", issue: "Open issue", resolved: "Resolved", approved: "Approved correction" };
const agents = { staff: "Movira AI", guest: "Guest AI", calendar: "Calendar AI", crm: "CRM Marketing", scheduling: "Scheduling AI" };
const initial = { agent: null, days: 0, rating: "all", status: "all", search: "", offset: 0, category: null };
const time = value => new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function Options({ label, value, options, change, disabled }) {
  return <label>{label}<AiSelect aria-label={label} value={value || ""} onChange={e => change(e.target.value)} disabled={disabled}>
    {Object.entries(options).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </AiSelect></label>;
}

function Rating({ value }) {
  if (value == null) return <span>Unrated</span>;
  return value ? <span className="sr-good"><FiThumbsUp/> Like</span> : <span className="sr-bad"><FiThumbsDown/> Dislike</span>;
}

function Answer({ text }) {
  // Keep archived content inert while rendering emphasis and report bullets.
  return <div className="sr-answer">{(text || "").replace(/^- /gm, "\u2022 ").split(/(\*\*[^*\n]+\*\*)/g)
    .map((part, index) => index % 2 ? <strong key={index}>{part.slice(2, -2)}</strong> : part)}</div>;
}

function Conversation({ scope, row }) {
  const [offset, setOffset] = useState(0);
  const result = useStaffReviewsQuery({ ...scope, thread: row.request_id, offset });
  if (result.isError) return <p role="alert">Could not load the conversation.</p>;
  if (!result.currentData) return <p>Loading conversation…</p>;
  return <div className="sr-thread">
    {result.currentData.rows.map(item => <article key={item.request_id} aria-current={item.request_id === row.request_id}>
      <small>{time(item.created_at)} · <Rating value={item.positive}/></small>
      <strong>{item.question}</strong><Answer text={item.answer}/>
      {item.comment && <blockquote>{item.comment}</blockquote>}
    </article>)}
    {(offset > 0 || result.currentData.more) && <div className="sr-tools">
      <button disabled={!offset} onClick={() => setOffset(offset - 20)}>Earlier</button>
      <button disabled={!result.currentData.more} onClick={() => setOffset(offset + 20)}>Later</button>
    </div>}
  </div>;
}

function FeedbackForm({ scope, agent, onBusy, onDirty, cancel, saved }) {
  const [entry, setEntry] = useState(() => ({
    agent: agent || "", request_id: crypto.randomUUID(), question: "", answer: "",
    comment: "", correction: "", source_ref: "", rating: "",
  }));
  const [collect, result] = useCollectAgentFeedbackMutation();
  function update(field, value) {
    setEntry(previous => ({ ...previous, [field]: value }));
    onDirty(true);
  }
  async function submit(event) {
    event.preventDefault();
    if (result.isLoading) return;
    const { rating, ...fields } = entry;
    onBusy(true);
    try {
      const response = await collect({ ...scope, ...fields, positive: rating === "positive" }).unwrap();
      saved(entry.agent, response.data.request_id);
    } catch { /* Retain the same request ID for retries. */ }
    finally { onBusy(false); }
  }
  const valid = entry.agent && entry.rating && entry.question.trim() && entry.answer.trim()
    && (entry.rating === "positive" || entry.correction.trim() || entry.comment.trim());
  return <form className="ai-box sr-detail" onSubmit={submit}>
    <h3>Record feedback · Location #{scope.locationId}</h3>
    <small>Use a redacted example. Leave out customer details, private staff information and credentials.</small>
    <div className="sr-tools">
      <Options label="AI agent" value={entry.agent} change={v => update("agent", v)} options={{ "": "Select agent", ...agents }} disabled={result.isLoading}/>
      <Options label="Rating" value={entry.rating} change={v => update("rating", v)} options={{ "": "Select rating", positive: "Like", negative: "Dislike" }} disabled={result.isLoading}/>
      <label>Source reference (optional)<input value={entry.source_ref} maxLength={120} disabled={result.isLoading}
        placeholder="Conversation, workflow or draft ID" onChange={e => update("source_ref", e.target.value)}/></label>
    </div>
    <details><summary>Live regression test inputs</summary>
      <p>Use <code>live-replay</code> as the source reference and enter redacted JSON in Question or task. Approve the expected output before running.</p>
      <ul>
        <li>Movira AI help uses question and guide. Guest AI uses message and fact.</li>
        <li>Calendar uses a year, for example <code>{'{"year":2027}'}</code>. Expect 2027-01-01.</li>
        <li>CRM uses brief, brand_guidance and approved_facts. Expect subject and body on separate lines.</li>
        <li>Scheduling uses roster_preview inputs. Expect an ordered compact JSON array of worker IDs, "open" or "closed".</li>
      </ul>
    </details>
    {[["question", "Question or task", 4000], ["answer", "Original answer or draft", 8000],
      ["correction", "Suggested correction", 4000], ["comment", "Comment", 300]].map(([field, label, max]) =>
      <label key={field}>{label}<textarea rows={field === "answer" ? 4 : 2} maxLength={max} disabled={result.isLoading}
        value={entry[field]} onChange={e => update(field, e.target.value)}/></label>)}
    {entry.rating === "negative" && <small>Include a correction or comment for a dislike.</small>}
    {result.error && <p role="alert">{result.error.data?.message || "Could not confirm submission. Retry without changing the example."}</p>}
    <div className="ai-title">
      <button type="button" className="sr-link" disabled={result.isLoading} onClick={cancel}>Cancel</button>
      <button className="a-btn a-btn--primary" disabled={!valid || result.isLoading}>Save feedback</button>
    </div>
  </form>;
}

function RunApproved({ scope, busy, dirty, onBusy, refresh }) {
  const [run] = useReplayFeedbackMutation();
  const [list] = useLazyStaffReviewsQuery();
  const [message, setMessage] = useState("");
  const ask = useConfirmAction();
  async function start() {
    if (!await ask("Replay approved cases for all agents at location #" + scope.locationId + "? This may use model tokens.", "Run tests", "Cancel")) return;
    onBusy(true);
    const cases = [];
    const errors = new Set();
    let passed = 0, failed = 0, review = 0, unavailable = 0;
    try {
      for (let offset = 0; ; offset += 20) {
        const page = await list({ ...scope, status: "approved", search: "live-replay", offset }).unwrap();
        cases.push(...page.rows.filter(row => row.source_ref === "live-replay"));
        if (offset + 20 >= page.summary.answers) break;
      }
      const unique = [...new Map(cases.map(row => [row.request_id, row])).values()];
      for (const row of unique) {
        setMessage("Running " + (passed + failed + review + unavailable + 1) + " of " + unique.length);
        try {
          const { data } = await run({ ...scope, request_id: row.request_id, version: row.review_version }).unwrap();
          if (data.outcome === "passed") passed++;
          else if (data.outcome === "review") review++;
          else failed++;
        } catch (error) {
          unavailable++;
          errors.add(agents[row.agent] + " - " + (error.data?.message || "No result returned."));
        }
      }
      setMessage(unique.length ? [passed + " passed", failed + " failed", review + " to review", unavailable + " unavailable"].join(" / ") + (errors.size ? ". " + [...errors].join(" ") : "")
        : "No approved live cases at this location.");
      refresh();
    } catch { setMessage("Could not load approved cases."); }
    finally { onBusy(false); }
  }
  return <div className="sr-tools">
    <button className="a-btn a-btn--ghost" disabled={busy || dirty} onClick={start}>Run all live tests</button>
    <small>All agents at this location, regardless of filters. May consume model tokens.</small>
    {message && <span role="status">{message}</span>}
  </div>;
}

const checks = {
  staff: "Booking-date chart totals against bookings",
  guest: "Indexed guidance and historical price replies",
  scheduling: "Draft duration, position, leave and overlaps",
  calendar: "Draft date ranges and New Year's Day",
  crm: "Campaign draft fields and approved fact references",
};

const sections = [
  ["Review inbox", FiInbox],
  ["Accuracy", FiBarChart2],
  ["Database evidence", FiDatabase],
  ["Regression tests", FiCheckSquare],
];

function ScoreGrid({ rows, columns }) {
  return <div className="ac-history sr-grid">
    <AeroDataGrid columns={columns} data={rows} rowKey={row => row.id}
      enableColumns={false} enableViews={false} enableExport={false} enableColumnFilters={false}/>
  </div>;
}

function Evidence({ snapshot, locationId }) {
  if (!snapshot) return <p>Database monitoring is disabled or awaiting its first scan.</p>;
  if (!snapshot.rows) return <p role="alert">Database scan unavailable. Check worker health and source permissions.</p>;
  return <section className="ai-box sr-accuracy">
    <div className="ai-title"><h3>Database evidence</h3><small>Location #{locationId} &middot; {time(snapshot.at)}</small></div>
    {snapshot.alerts && <div role={Object.keys(snapshot.alerts).length ? "alert" : "status"}>
      <strong>{Object.keys(snapshot.alerts).length ? "Release blocked" : "Evidence checks passed"}</strong>
      {Object.entries(snapshot.alerts).map(([key, reasons]) =>
        <div key={key}>{agents[key]} · {reasons.join(" · ")}</div>)}
    </div>}
    <p>All agents at this location. Checks run every five minutes. A difference can reflect a later edit or payment.</p>
    <ScoreGrid rows={Object.keys(agents).map(id => ({id, ...snapshot.rows[id]}))} columns={[
      column("id", "Agent", r => agents[r.id], 150),
      column("check", "Check", r => <span className="sr-wrap">{checks[r.id]}</span>, 270),
      column("checked", "Checked", r => !snapshot.rows[r.id] ? "Inactive" : r.checked || "No evidence", 125),
      column("flagged", "Flagged", r => <span className={r.flagged ? "sr-bad" : ""}>{r.checked ? r.flagged : "-"}</span>, 100),
      column("skipped", "Skipped", r => r.skipped ?? "-", 100),
      column("trend", "Match trend", r => {
        const trend = snapshot.trends?.[r.id];
        if (!trend?.length) return "No scans";
        return <details><summary>{trend.at(-1) == null ? "No rate" : trend.at(-1) + "%"}</summary>
          <small className="sr-wrap">{trend.map(n => n == null ? "-" : n + "%").join(" / ")}</small></details>;
      }, 160),
    ]}/>
    <small>Expand a rate for the last {snapshot.samples} scans, oldest first. Skips are excluded. Up to 100 recent eligible charts. These checks cover saved records and index coverage, not every generated answer.</small>
  </section>;
}

function Accuracy({ scores, agent, openReviews, busy }) {
  const rows = Object.keys(agents).filter(id => !agent || agent === id).map(id => ({
    reviewed: 0, correct: 0, approved: 0, passed: 0, failed: 0, review: 0,
    ...scores.find(s => s.agent === id), id,
  }));
  return <section className="ai-box sr-accuracy">
    <h3>Accuracy by agent</h3>
    <p>Select an agent to review its answers. Accuracy counts verified correct originals among reviewed examples. Likes alone do not count.</p>
    <ScoreGrid rows={rows} columns={[
      column("id", "Agent", r => <button className="sr-link" disabled={busy} onClick={() => openReviews(r.id)}>{agents[r.id]}</button>, 155),
      column("reviewed", "Reviewed", r => r.reviewed, 110),
      column("accuracy", "Accuracy", r => r.reviewed ? (100*r.correct/r.reviewed).toFixed(1)+"%" : "No reviews", 120),
      column("approved", "Approved", r => r.approved, 105),
      column("pending", "Pending", r => r.approved-r.passed-r.failed-r.review, 100),
      column("passed", "Passed", r => <span className="sr-good">{r.passed}</span>, 90),
      column("failed", "Failed", r => <span className={r.failed ? "sr-bad" : ""}>{r.failed}</span>, 90),
      column("review", "To review", r => r.review, 105),
    ]}/>
    <small>Pending means no scored output yet. Tests check business facts and known paraphrases. Review uncertain wording against the source. Original accuracy is independent of replay results.</small>
  </section>;
}

function LiveReplay({ row, scope, onBusy, dirty, saved }) {
  const [run, state] = useReplayFeedbackMutation();
  async function replay() {
    onBusy(true);
    try {
      await run({ ...scope, request_id: row.request_id, version: row.review_version }).unwrap();
      saved();
    } catch { /* Show the scoped error below. */ }
    finally { onBusy(false); }
  }
  return <section className="sr-test">
    <h3>Live replay &middot; {row.regression.outcome} &middot; Revision {row.review_version}</h3>
    <strong>{row.regression.reason}</strong>
    {row.regression.tested_at && <><small>Last output &middot; {time(row.regression.tested_at)}</small>
      <Answer text={row.regression.actual}/></>}
    <small>Replays the approved inputs only. Model calls can consume tokens. No drafts are published or sent.</small>
    <button type="button" className="a-btn a-btn--primary" disabled={dirty || state.isLoading} onClick={replay}>
      {state.isLoading ? "Running..." : "Run live test"}</button>
    {state.error && <p role="alert">{state.error.data?.message || "Replay unavailable."}</p>}
  </section>;
}

function Regression({ row, scope, saved, onBusy, onDirty, dirty }) {
  const [output, setOutput] = useState("");
  const [collect, result] = useCollectAgentFeedbackMutation();
  const [id, setId] = useState(() => crypto.randomUUID());
  const test = row.regression;
  async function run() {
    onBusy(true);
    try {
      await collect({ ...scope, request_id: id, agent: row.agent, question: row.question,
        answer: output.trim(), positive: output.trim() === row.correction, comment: "Regression sample",
        source_ref: "regression:" + row.request_id + ":" + row.review_version }).unwrap();
      setOutput(""); setId(crypto.randomUUID()); onDirty(false); saved();
    } catch { /* Keep the sample for retry. */ }
    finally { onBusy(false); }
  }
  return <section className="sr-test">
    <h3>Regression test &middot; {test.outcome} &middot; Revision {row.review_version}</h3>
    <strong>{test.reason}</strong>
    {test.actual && <Answer text={test.actual}/>}
    <small>Original answer {test.baseline_match ? "matched" : "differed from"} the correction.
      {test.tested_at && " Last checked " + time(test.tested_at)}</small>
    <label>New output for this same task
      <textarea rows={3} maxLength={8000} value={output} disabled={result.isLoading || (dirty && !output)}
        placeholder="Paste a redacted result from the same inputs. Check dates, amounts and policy conditions."
        onChange={e => { setOutput(e.target.value); setId(crypto.randomUUID()); onDirty(Boolean(e.target.value)); }}/>
    </label>
    {result.error && <p role="alert">Could not record the test. Check the revision and retry.</p>}
    <button type="button" className="a-btn a-btn--primary" disabled={!output.trim() || result.isLoading} onClick={run}>Check output</button>
  </section>;
}

function Detail({ row, scope, onDirty, onBusy, saved, dirty }) {
  const [testing, setTesting] = useState(false);
  const [correction, setCorrection] = useState(row.correction || "");
  const [status, setStatus] = useState(row.review_status);
  const [note, setNote] = useState(row.review_note || "");
  const [category, setCategory] = useState(row.issue_type || "");
  const [thread, setThread] = useState(false);
  const [save, mutation] = useReviewStaffAnswerMutation();
  const issue = ["issue", "resolved", "approved"].includes(status);
  function update(set, value) { set(value); onDirty(true); }
  async function submit(event) {
    event.preventDefault();
    onBusy(true);
    try {
      await save({ ...scope, request_id: row.request_id, version: row.review_version, status,
        category: issue ? category : null, note: note.trim(), correction: correction.trim() }).unwrap();
      onDirty(false);
      saved();
    } catch { /* Keep unsaved changes and show the API error. */ }
    finally { onBusy(false); }
  }
  return <section className="ai-box sr-detail">
    <div className="ai-title"><small>{agents[row.agent]} · {time(row.created_at)} · {row.source}</small>
      {row.feedback_origin === "chat" && <button className="sr-link" aria-expanded={thread} onClick={() => setThread(!thread)}>
        {thread ? "Hide conversation" : "View conversation"}</button>}</div>
    {row.source_ref && <small>Reported reference · {row.source_ref}</small>}
    {thread ? <Conversation scope={scope} row={row}/> : <>
    <h3>{row.question}</h3>
    <Answer text={row.answer}/>
    <div className="sr-vote"><Rating value={row.positive}/>{row.rated_at && <small>{time(row.rated_at)}</small>}</div>
    {row.comment && <blockquote>{row.comment}</blockquote>}
    </>}
    <details><summary>Answer reference</summary><small>{row.request_id}</small></details>
    {row.regression && row.source_ref === "live-replay" && <LiveReplay row={row} scope={scope} onBusy={onBusy} dirty={dirty} saved={() => saved(true)}/>}
    {row.regression && row.source_ref !== "live-replay" && <Regression row={row} scope={scope} saved={() => saved(true)}
      onBusy={onBusy} dirty={dirty} onDirty={v => { setTesting(v); onDirty(v); }}/> }
    <form onSubmit={submit}>
      <fieldset disabled={testing} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: "grid", gap: 12 }}>
      <h3>Accuracy review</h3>
      {row.attention && row.review_status === "unreviewed" && <small>
        Check the original request and source data before confirming an issue.
      </small>}
      <div className="sr-tools">
        <Options label="Finding" value={status} change={v => update(setStatus, v)} options={statuses} disabled={mutation.isLoading}/>
        {issue && <Options label="Issue type" value={category} change={v => update(setCategory, v)}
          options={{ "": "Choose a type", ...categories }} disabled={mutation.isLoading}/>}
      </div>
      {status === "approved" && <small>Verify the expected answer against the source. Saving creates a new test revision and resets its result.</small>}
      <label>{status === "approved" ? "Expected answer (required)" : "Suggested correction"}
        <textarea value={correction} maxLength={4000} disabled={mutation.isLoading} rows={3}
          placeholder="What should the agent have returned?" onChange={e => update(setCorrection, e.target.value)}/>
      </label>
      <label>Internal note{issue ? " (required)" : ""}
        <textarea value={note} maxLength={1500} disabled={mutation.isLoading} rows={3}
          placeholder="Record the expected answer, supporting evidence or fix tested."
          onChange={e => update(setNote, e.target.value)}/>
      </label>
      <div className="ai-title">
        <small>{row.reviewed_at ? "Last saved by #" + row.reviewer_id + " · " + time(row.reviewed_at) : "Visible only in Control"}</small>
        <button className="a-btn a-btn--primary" disabled={!dirty || (status === "approved" && !correction.trim()) || mutation.isLoading || (issue && (!category || !note.trim()))}>
          {mutation.isLoading ? "Saving…" : "Save review"}</button>
      </div>
      {mutation.error && <p role="alert">{mutation.error.data?.message || "Could not save the review."}</p>}
      </fieldset>
    </form>
  </section>;
}

export default function StaffReviews({ scope, busy, dirty, onDirty, onBusy }) {
  const ask = useConfirmAction();
  const [section, setSection] = useState(0);
  const [adding, setAdding] = useState(false);
  const [filters, setFilters] = useState(initial);
  const [search, setSearch] = useState("");
  const [selected, select] = useState(null);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const query = useStaffReviewsQuery({ ...scope, ...filters }, { refetchOnMountOrArgChange: true, pollingInterval: dirty || busy ? 0 : 300000 });
  const data = query.currentData;
  const stats = data?.summary;
  const row = data?.rows.find(item => item.request_id === selected) || data?.rows[0];
  async function proceed() {
    if (busy || (dirty && !await ask("Discard unsaved review changes?"))) return false;
    if (dirty) setRevision(v => v + 1);
    onDirty(false);
    setNotice("");
    return true;
  }
  async function filter(patch) {
    if (!await proceed()) return;
    setFilters({ ...filters, offset: 0, ...patch });
    if (patch.search !== undefined) setSearch(patch.search);
    select(null);
  }
  async function reload() {
    if (!await proceed()) return;
    select(null);
    query.refetch();
  }
  const end = filters.offset + (data?.rows.length || 0);
  if (adding) return <div className="staff-reviews">
    <FeedbackForm scope={scope} agent={filters.agent} onBusy={onBusy} onDirty={onDirty}
      cancel={async () => { if (await proceed()) setAdding(false); }}
      saved={(agent, id) => {
        onDirty(false); setAdding(false); setSearch(""); setFilters({ ...initial, agent });
        select(id); setNotice("Feedback saved for review."); query.refetch();
      }}/>
  </div>;
  return <div className="staff-reviews uq-workspace">
    <nav className="dash-sections uq-tabs" aria-label="Feedback sections">
      {sections.map(([name,Icon],i) => <button key={name} aria-pressed={section===i} disabled={busy}
        onClick={async () => { if (section!==i && await proceed()) setSection(i); }}>
        <Icon aria-hidden="true"/>{name}</button>)}
    </nav>
    <div className="ai-title sr-header">
      <p>{["Review saved chats and submitted examples. Corrections do not change live answers.",
        "Compare verified answers and the latest results for approved corrections.",
        "Compare saved outputs with location records and published knowledge.",
        "Review test cases and run approved examples for this location."][section]}</p>
      <div className="sr-actions">
        <button className="a-btn a-btn--ghost" onClick={reload} disabled={busy || query.isFetching}><FiRefreshCw/> Refresh</button>
        {section===0 && <button className="a-btn a-btn--primary" disabled={busy} onClick={async () => { if (await proceed()) setAdding(true); }}><FiPlus/> Add feedback</button>}
      </div>
    </div>
    {section<2 && <section className="ai-box sr-tools sr-filters">
      <Options label="Agent" value={filters.agent} options={{ "": "All agents", ...agents }}
        change={v => filter({ agent: v || null })} disabled={busy}/>
      <form onSubmit={e => { e.preventDefault(); filter({ search: search.trim() }); }}>
        <label>Search answers<input type="search" value={search} maxLength={200}
          placeholder="Question, answer, comment or ID" onChange={e => setSearch(e.target.value)}/></label>
        <button aria-label="Search feedback" title="Search feedback" disabled={busy}><FiSearch/></button>
      </form>
      <Options label="Asked" value={String(filters.days)} options={{ 0: "All time", 7: "Last 7 days", 30: "Last 30 days", 90: "Last 90 days" }}
        change={v => filter({ days: Number(v) })} disabled={busy}/>
      <Options label="Rating" value={filters.rating} options={{ all: "All ratings", positive: "Likes", negative: "Dislikes", none: "Unrated", comment: "With comments" }}
        change={rating => filter({ rating })} disabled={busy}/>
      <Options label="Review status" value={filters.status} options={{ all: "All statuses", attention: "Needs attention", ...statuses }}
        change={status => filter({ status })} disabled={busy}/>
      <Options label="Category" value={filters.category} options={{ "": "All categories", ...categories }}
        change={v => filter({ category: v || null })} disabled={busy}/>
      <button className="sr-link" disabled={busy} onClick={() => filter(initial)}>Reset filters</button>
    </section>}
    {notice && <p role="status">{notice}</p>}
    {query.isError ? <p role="alert">Reviews unavailable. Refresh to retry.</p> : !stats ? <p>Loading feedback…</p> : <>
      {section===2 ? <Evidence snapshot={data.evidence} locationId={scope.locationId}/> :
       section===3 ? <div className="sr-regression">
         <section className="ai-box"><h3>Approved corrections</h3>
           <RunApproved {...{scope, dirty, busy, onBusy}} refresh={query.refetch}/>
         </section>
         <section className="ai-box"><h3>Release checks</h3>
           <ReleaseCases {...{scope, dirty, busy, onBusy}} refresh={query.refetch}/>
         </section>
       </div> : section===1 ? (data.accuracy ? <Accuracy scores={data.accuracy} agent={filters.agent}
         openReviews={async id => { await filter({agent:id}); setSection(0); }} busy={busy}/> :
         <p role="status">Accuracy scores are unavailable for this location.</p>) : <>
      <div className="sr-stats">
        {Object.entries({ Conversations: stats.conversations, Answers: stats.answers, Likes: stats.likes, Dislikes: stats.dislikes,
          Comments: stats.comments, "Needs attention": stats.attention, "Open issues": stats.issues, Resolved: stats.resolved })
          .map(([name, count]) => <div key={name}><small>{name}</small><strong>{count}</strong></div>)}
      </div>
      {data.patterns.length > 0 && <div className="sr-tools"><strong>Open issues by category</strong>
        {data.patterns.map(item => <button className="sr-link" key={item.issue_type}
          onClick={() => filter({ category: item.issue_type, status: "issue" })}>{categories[item.issue_type]} · {item.total}</button>)}</div>}
      {!row ? <section className="ai-box"><h3>No matching feedback</h3><p>Reset filters or record an example for this location.</p></section> :
      <div className="sr-layout">
        <section className="ai-box sr-list">
          <div className="ai-title"><h3>Answers</h3><small>{filters.offset + 1}–{end} of {stats.answers}</small></div>
          {data.rows.map(item => <button key={item.request_id} disabled={busy} aria-current={item === row}
            onClick={async () => { if (item !== row && await proceed()) select(item.request_id); }}>
            <small>{agents[item.agent]} · {time(item.created_at)}</small>
            <strong>{item.question}</strong>
            <div className="ai-title"><Rating value={item.positive}/><span className={item.attention ? "sr-bad" : ""}>
              {item.attention && item.review_status !== "issue" ? "Needs attention" : statuses[item.review_status]}</span></div>
          </button>)}
          {stats.answers > 20 && <div className="ai-title">
            <button disabled={!filters.offset || busy} onClick={() => filter({ offset: filters.offset - 20 })}>Previous</button>
            <button disabled={end >= stats.answers || busy} onClick={() => filter({ offset: end })}>Next</button>
          </div>}
        </section>
        <Detail key={[row.request_id, row.review_version, revision].join("-")} row={row} scope={scope} dirty={dirty} onDirty={onDirty} onBusy={onBusy}
          saved={tested => { setNotice(tested ? "Output checked." : "Review saved."); if (filters.offset && data.rows.length === 1) setFilters({ ...filters, offset: 0 }); else query.refetch(); }}/>
      </div>}
      </>}
    </>}
  </div>;
}
