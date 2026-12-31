import JobRunDialog from "./JobRunDialog";
import JobScheduleDialog from "./JobScheduleDialog";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FiCalendar, FiClock, FiEdit2, FiPause, FiPlay, FiPower } from "react-icons/fi";
import AeroDataGrid from "../../components/aero/AeroDataGrid";
import "../../components/aero/controlGridLayout.css";
import { dateTime, frequencyLabel, historyPagination, jobStatus } from "../../features/saas/backgroundJobGrid";
import { runCoverage } from "../../features/saas/jobRunParameters";
import { useSupportLocationsQuery } from "../../features/support/supportApi";
import { baseApi } from "../../api/baseApi";

const root = "/saas/background-jobs";
const jobsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    backgroundJobRegions: builder.query({ query: () => root + "/regions" }),
    backgroundJobs: builder.query({ query: (region) => root + "/" + region }),
    backgroundJobRuns: builder.query({
      query: ({ region, key, before }) => ({
        url: root + "/" + region + "/" + key + "/runs",
        params: before ? { before } : undefined,
      }),
    }),
    changeBackgroundJob: builder.mutation({
      query: ({ region, key, enabled }) => ({
        url: root + "/" + region + "/" + key, method: "PATCH", body: { enabled },
      }),
    }),
    changeBackgroundJobSchedule: builder.mutation({
      query: ({ region, key, schedule }) => ({
        url: root + "/" + region + "/" + key + "/schedule", method: "PATCH", body: { schedule },
      }),
    }),
    runBackgroundJob: builder.mutation({
      query: ({ region, key, parameters }) => ({ url: root + "/" + region + "/" + key + "/run", method: "POST", body: parameters }),
    }),
  }),
});

const jobInformation = {
  "booking-maintenance": {
    summary: "Processes pending schedules, unpaid booking deadlines and customer reminders.",
    steps: [
      "Find Reserved, Pending, or Confirmed bookings in the Bookings table that are fully unpaid, have a balance due, and have automatic cancellation enabled. Skip imported bookings.",
      "Check whether the booking’s configured cancellation deadline has passed.",
      "Lock the booking and check again for payments. Keep the booking if a payment has already been recorded or captured.",
      "Cancel the eligible booking and its active items, release its capacity, and record the change in booking history.",
      "Attempt to send the cancellation notification after the database update succeeds.",
    ],
    stepsLabel: "Unpaid booking cancellation steps",
    impact: "Eligible unpaid bookings may keep holding capacity past their deadline. Waiver expiry and upcoming session reminders may arrive late.",
  },
  "booking-summary": {
    summary: "Processes the queue that refreshes booking item summaries.",
    impact: "Booking lists may show stale item information, guest counts or visit dates until the queue catches up.",
  },
  "customer-experience": {
    summary: "Processes due feedback requests and retries failed handoffs.",
    impact: "Customers may receive feedback requests late, and failed handoffs can remain unresolved.",
  },
  "voucher-expiry": {
    summary: "Marks eligible vouchers and related entitlements expired.",
    impact: "Expiry status and downstream reporting can lag.",
  },
  "employee-rates": {
    summary: "Copies scheduled staff pay rates to each employee's current rate once their start date arrives in the park's time zone.",
    impact: "Screens that show an employee's current rate may show the old rate after a scheduled raise. Labour costs and pay use the rate history and are not affected.",
  },
  "membership-daily": {
    summary: "Resets daily membership usage counters and expires memberships that have reached their end date.",
    impact: "Daily usage limits may carry over, and membership expiry status can lag.",
  },
  "membership-renewal": {
    summary: "Processes due automatic membership renewals.",
    impact: "Renewal processing and related charges can be delayed.",
  },
  "saas-invoices": {
    summary: "Generates due platform invoices, marks overdue invoices, sends reminders and applies collection policy.",
    impact: "Venue invoices, reminders and collection actions can be delayed.",
  },
  "session-cleanup": {
    summary: "Deletes expired session records and old employee password recovery challenges.",
    impact: "Expired records accumulate in the database. Expiry checks still apply when credentials are used.",
  },
  "guest-ai-retention": {
    summary: "Removes Guest AI data that has passed its configured retention period.",
    impact: "Eligible data remains stored beyond the configured retention period until cleanup resumes.",
  },
  "guest-ai-leads": {
    summary: "Processes pending Guest AI lead deliveries.",
    impact: "Staff may receive lead notifications late and miss timely follow-up.",
  },
  "terminal-sale-recovery": {
    summary: "Asks Nuvei about unfinished terminal sales and retries missing reader acknowledgements. It never charges, cancels or voids.",
    impact: "Completed or failed terminal payments can remain pending in the app and require follow-up.",
  },
  "refund-recovery": {
    summary: "Recovers interrupted refunds and voids and retries missing terminal acknowledgements.",
    impact: "Refund records can remain pending after the provider has processed them.",
  },
  "authorized-capture": {
    summary: "Processes eligible payment authorizations that still need capture or reconciliation.",
    impact: "Authorized payments can remain uncaptured, and some authorizations may expire before processing resumes.",
  },
  "capacity-hold-expiry": {
    summary: "Releases expired tentative booking holds and other expired capacity holds.",
    steps: [
      "Find Created bookings in the Bookings table that are still holding capacity.",
      "Check whether each booking’s configured tentative hold expiry time has passed.",
      "Release the hold and keep an unpaid booking in Created status. If payment was received, confirm the booking instead.",
      "Sweep other expired capacity holds so the released places can be booked again.",
    ],
    impact: "Expired holds may keep capacity unavailable for new bookings.",
  },
  "booking-completion": {
    summary: "Marks eligible bookings complete after their scheduled visit has ended.",
    impact: "Finished visits can retain their earlier status in booking lists and reports.",
  },
  "capacity-blocks": {
    summary: "Creates upcoming occurrences of recurring area and capacity blocks.",
    impact: "Future closures or reserved capacity may be missing from availability until the occurrences are created.",
  },
  "capacity-integrity": {
    summary: "Checks capacity records for mismatches and reports them without modifying bookings.",
    impact: "Capacity inconsistencies can go undetected until staff spot them or the monitor resumes.",
  },
  "historical-import-recovery": {
    summary: "Recovers interrupted historical import work.",
    impact: "Interrupted imports and their follow-up steps may stay incomplete.",
  },
  "waiver-delivery": {
    summary: "Sends pending outbound waiver submissions to the configured provider.",
    impact: "Completed waivers may take longer to appear in the provider system.",
  },
  "public-checkout-recovery": {
    summary: "Reconciles pending online checkout payments and resumes eligible checkout finalization.",
    impact: "A captured payment can take longer to appear as a confirmed booking.",
  },
  "customer-updates": {
    summary: "Drains the customer update queue to refresh customer data and derived statistics.",
    impact: "Customer profiles and lists may show stale activity or totals while updates are queued.",
  },
  "promo-issuance": {
    summary: "Processes queued promotional rewards earned through qualifying purchases.",
    impact: "Customers may have to wait for earned rewards to appear.",
  },
  "slot-generation": {
    summary: "Creates bookable session slots for schedules that are pending or still generating.",
    impact: "New or updated schedules may have gaps in bookable times until generation finishes.",
  },
  "slot-auto-extend": {
    summary: "Creates additional slots as eligible schedules move through their rolling booking window.",
    impact: "Farther-out dates gradually stop becoming available for booking.",
  },
  "crm-sender-warmup": {
    summary: "Runs eligible sender warmup activity in CRM.",
    impact: "Sender warmup progress can stall and delay readiness for planned sending volume.",
  },
  "crm-domain-cleanup": {
    summary: "Cleans up eligible unverified sending domains in CRM.",
    impact: "Stale unverified domains can stay listed until cleanup resumes.",
  },
};

const names = {
  succeeded: "Completed", failed: "Failed", interrupted: "Interrupted", queued: "Queued",
  running: "Running", cancelled: "Cancelled", disabled: "Disabled", ready: "Awaiting first run",
  unavailable: "Unavailable",
};
const failureLabels = {
  LEASE_EXPIRED: "Worker stopped reporting progress",
  SERVER_STOPPED: "Stopped by a server restart",
  IMPORT_RECOVERY_FAILED: "One or more import recovery steps failed",
  SLOT_GENERATION_FAILED: "Slot generation failed",
  SLOT_EXTENSION_FAILED: "Slot auto-extension failed",
  ANALYTICS_CRM_SYNC_OFF: "CRM summaries are turned off on this server",
  CRM_TABLES_MISSING: "This server has no CRM data",
};
const failureLabel = (code) => failureLabels[code] || code || "—";

const durationSeconds = (run) => run.started_at && run.finished_at
  ? (new Date(run.finished_at) - new Date(run.started_at)) / 1000
  : null;
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

const statusColors = {
  succeeded: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
  failed: "bg-red-500/15 text-red-800 dark:text-red-300",
  running: "bg-blue-500/15 text-blue-800 dark:text-blue-300",
  queued: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  interrupted: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
};

function statusColumn(getStatus) {
  const label = row => names[getStatus(row)] || getStatus(row) || "—";
  return {
    key: "status", label: "Status", width: 148, accessor: label, exportValue: label,
    render: row => (
      <span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold [overflow-wrap:normal] ${statusColors[getStatus(row)] || "bg-stone-500/10"}`}>
        {label(row)}
      </span>
    ),
  };
}

function timestampColumn(key, label, defaultVisible = true) {
  return {
    key, label, defaultVisible, width: label.length > 13 ? 168 : 140, filterType: "date",
    accessor: row => row[key] ? Date.parse(row[key]) : "",
    exportValue: row => dateTime(row[key]),
    render: row => {
      if (!row[key] || !Number.isFinite(Date.parse(row[key]))) return "—";
      const date = new Date(row[key]);
      return <time dateTime={row[key]} className="block tabular-nums">
        {date.toLocaleDateString()}
        <span className="block text-xs text-[var(--text-muted)]">{date.toLocaleTimeString()}</span>
      </time>;
    },
  };
}

function JobName({ job }) {
  const information = jobInformation[job.key];
  return (
    <div className="whitespace-normal break-words py-1 text-left">
      <span className="font-semibold">{job.name}</span>
      {information && (
        <>
          <p className="mt-1 text-xs font-normal leading-4 text-[var(--text-muted)]">{information.summary}</p>
          <details className="mt-1">
            <summary className="cursor-pointer underline">{information.steps ? "Steps and impact" : "Impact if it stops"}</summary>
            {information.steps && (
              <>
                {information.stepsLabel && <p className="mt-1 font-semibold">{information.stepsLabel}</p>}
                <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                  {information.steps.map((step) => <li key={step}>{step}</li>)}
                </ol>
              </>
            )}
            <p className="mt-1"><strong>Impact if it stops</strong> · {information.impact}</p>
          </details>
        </>
      )}
    </div>
  );
}

const jobColumns = [
  { key: "name", label: "Job name", width: 340, locked: true, truncate: false, render: job => <JobName job={job} /> },
  { key: "module", label: "Module", width: 136 },
  statusColumn(jobStatus),
  { key: "schedule", label: "Frequency", width: 138, accessor: job => frequencyLabel(job.schedule),
    exportValue: job => frequencyLabel(job.schedule), render: job => <span title={job.schedule}>{frequencyLabel(job.schedule)}</span> },
  timestampColumn("nextRun", "Next run"),
  timestampColumn("last_success_at", "Last completion"),
  timestampColumn("last_failure_at", "Last failure"),
  timestampColumn("created_at", "Last run created", false),
  timestampColumn("started_at", "Last start", false),
  timestampColumn("finished_at", "Last end", false),
];

// Runs for chosen dates or a location have the scope "parameters".
const runLabel = run => "#" + run.id + (run.scope && !run.parameters ? " · Schedule " + run.scope : "");
const triggerLabel = run => run.trigger === "manual" ? "Manual · " + run.requested_by : "Scheduled";
const historyColumns = locationName => [
  { key: "id", label: "Run", width: 150, locked: true, filterType: "text", render: runLabel, exportValue: runLabel },
  { key: "trigger", label: "Trigger", width: 165, accessor: triggerLabel, exportValue: triggerLabel },
  { key: "parameters", label: "Dates and location", width: 230, truncate: false,
    accessor: run => runCoverage(run.parameters, locationName), exportValue: run => runCoverage(run.parameters, locationName),
    render: run => runCoverage(run.parameters, locationName) || "—" },
  statusColumn(run => run.status),
  timestampColumn("created_at", "Created"),
  timestampColumn("started_at", "Started"),
  timestampColumn("finished_at", "Finished"),
  { key: "duration", label: "Duration (s)", width: 128, filterType: "number", accessor: durationSeconds,
    render: run => durationSeconds(run)?.toFixed(1) ?? "—", exportValue: run => durationSeconds(run) ?? "" },
  { key: "failure_code", label: "Failure", width: 220, accessor: run => failureLabel(run.failure_code),
    exportValue: run => failureLabel(run.failure_code) },
];

function RunHistory({ region, job, locationName, onClose }) {
  const dialogRef = useRef(null);
  const columns = useMemo(() => historyColumns(locationName), [locationName]);
  const [cursors, setCursors] = useState([null]);
  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);
  const before = cursors.at(-1);
  const { currentData, isFetching, isError } = jobsApi.useBackgroundJobRunsQuery(
    { region, key: job.key, before }, { pollingInterval: before ? 0 : 5000 },
  );
  const rows = currentData?.data ?? [];
  const page = cursors.length;
  return (
    <dialog ref={dialogRef} onClose={onClose} aria-labelledby="job-history-title"
      className="m-auto max-h-[92dvh] w-[calc(100%-2rem)] max-w-[1440px] overflow-y-auto rounded-xl border border-stone-200 bg-[var(--surface-app)] p-5 text-[var(--text-strong)] shadow-xl backdrop:bg-black/40">
      <div className="flex items-start justify-between gap-4">
        <h2 id="job-history-title" className="text-lg font-semibold">{job.name} run history</h2>
        <form method="dialog"><button type="submit" className="rounded border px-3 py-1 text-sm">Close</button></form>
      </div>
      <p className="mb-3 text-sm text-[var(--text-muted)]">Sorting, filters and exports apply to the current page of up to 50 runs.</p>
      {isError && <p role="alert">Run history could not be loaded.</p>}
      {/* Keep grid menus inside the native dialog's interactive subtree. */}
      <div data-app="admin" style={{ "--a-data-grid-max-height": "68dvh", "--a-data-grid-min-height": "260px" }}>
        <AeroDataGrid columns={columns} data={rows} rowKey={run => run.id}
          prefsKey="control-job-history" exportFileName={job.key + "-runs-" + region + "-" + page}
          exportTitle={job.name + " run history · " + region} loading={isFetching && !currentData}
          emptyTitle={rows.length ? "No runs match these filters." : "No runs on this page."}
          emptyHint="" pagination={historyPagination(cursors, rows, isFetching, setCursors)} />
      </div>
      {page > 1 && !rows.length && !isFetching && (
        <button type="button" className="underline" onClick={() => setCursors(cursors.slice(0, -1))}>Newer runs</button>
      )}
    </dialog>
  );
}

export default function BackgroundJobs() {
  const [selectedRegion, setSelectedRegion] = useState("");
  const [selectedJob, setSelectedJob] = useState("");
  const [scheduleEditor, setScheduleEditor] = useState(null);
  const [runEditor, setRunEditor] = useState(null);
  const [nameFilter, setNameFilter] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [notice, setNotice] = useState(null);
  const { data: regionData, isError: regionsFailed } = jobsApi.useBackgroundJobRegionsQuery();
  const regions = regionData?.data ?? [];
  const region = selectedRegion || regions[0];
  const { currentData, isFetching, isError, refetch } = jobsApi.useBackgroundJobsQuery(region, {
    skip: !region, pollingInterval: 5000,
  });
  const [change, { isLoading: changing }] = jobsApi.useChangeBackgroundJobMutation();
  const [changeSchedule, { isLoading: savingSchedule }] = jobsApi.useChangeBackgroundJobScheduleMutation();
  const [run, { isLoading: requesting }] = jobsApi.useRunBackgroundJobMutation();
  const jobs = currentData?.data ?? [];
  const job = jobs.find(({ key }) => key === selectedJob);
  const search = nameFilter.trim().toLowerCase();
  // Empty while a region's backend is too old to send modules.
  const modules = [...new Set(jobs.map((job) => job.module).filter(Boolean))].sort(collator.compare);
  const activeModule = modules.includes(moduleFilter) ? moduleFilter : "";
  const visibleJobs = jobs
    .filter((job) => job.name.toLowerCase().includes(search) && (!activeModule || job.module === activeModule))
    .sort((a, b) => collator.compare(a.name, b.name));

  const editing = jobs.find(item => item.key === scheduleEditor);
  const choosing = jobs.find(item => item.key === runEditor);
  // This list is of the first region, the one Control itself runs in. Another
  // region's parks have their own numbers.
  const ownRegion = region === regions[0];
  const { data: locationData, isError: locationsFailed } = useSupportLocationsQuery(undefined, { skip: !ownRegion || !(choosing || job) });
  const locations = locationData?.data;
  const locationName = useCallback(id => (ownRegion && locations?.find(park => park.locationId === id)?.legalBusinessName)
    || "Location " + id, [ownRegion, locations]);

  async function runWith(job, parameters) {
    setNotice(null);
    try {
      await run({ region, key: job.key, parameters }).unwrap();
      setRunEditor(null);
      setNotice({ text: job.name + " queued · " + runCoverage(parameters, locationName) });
      void refetch();
    } catch (error) {
      setNotice({ error: true, text: error?.data?.message || "The job could not be started." });
    }
  }

  async function saveSchedule(key, schedule) {
    setNotice(null);
    try {
      await changeSchedule({ region, key, schedule }).unwrap();
      setScheduleEditor(null);
      setNotice({ text: schedule === null ? "Default schedule restored." : "Schedule saved." });
      void refetch();
    } catch (error) {
      setNotice({ error: true, text: error?.data?.message || "Could not save the schedule." });
    }
  }

  async function update(job, manual) {
    setNotice(null);
    try {
      if (manual) await run({ region, key: job.key }).unwrap();
      else await change({ region, key: job.key, enabled: !job.enabled }).unwrap();
      setNotice({ text: manual ? job.name + " queued." : job.name + (job.enabled ? " disabled." : " enabled.") });
      void refetch();
    } catch (error) {
      setNotice({ error: true, text: error?.data?.message || "The job action failed." });
    }
  }

  function rowActions(row) {
    // The actions menu may stay open across a polling refresh.
    const job = jobs.find(item => item.key === row.key);
    if (!job) return null;
    const busy = changing || requesting || savingSchedule;
    return (
      <>
        <button type="button" className="icon-btn" aria-haspopup="dialog" aria-label="View history" title="View history"
          onClick={() => setSelectedJob(job.key)}><FiClock /></button>
        <button type="button" className="icon-btn" aria-label={job.enabled ? "Disable" : "Enable"} title={job.enabled ? "Disable" : "Enable"}
          disabled={busy || !job.available} onClick={() => update(job, false)}>{job.enabled ? <FiPause /> : <FiPower />}</button>
        {job.manual && <button type="button" className="icon-btn" aria-label="Run now" title="Run now"
          disabled={busy || !job.available || !job.enabled || job.queued || job.running} onClick={() => { if (job.key === "ledger-sweep" && job.takesParameters) { setNotice(null); setRunEditor(job.key); } else update(job, true); }}><FiPlay /></button>}
        {job.takesParameters && <button type="button" className="icon-btn" aria-label="Run with parameters" title="Run with parameters" aria-haspopup="dialog"
          disabled={busy || !job.available || !job.enabled || job.queued} onClick={() => { setNotice(null); setRunEditor(job.key); }}><FiCalendar /></button>}
        {job.scheduleEditable && <button type="button" className="icon-btn" aria-label="Edit schedule" title="Edit schedule" aria-haspopup="dialog"
          disabled={busy} onClick={() => { setNotice(null); setScheduleEditor(job.key); }}><FiEdit2 /></button>}
      </>
    );
  }

  return (
    <section aria-label="Background Jobs" className="space-y-5 p-2 md:p-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-bold">Background Jobs</h1>
        <div className="flex flex-wrap items-center gap-4">
          <input type="search" aria-label="Filter by job name" placeholder="Filter by job name"
            value={nameFilter} onChange={event => setNameFilter(event.target.value)}
            className="max-w-full rounded-lg border border-stone-300 bg-transparent px-3 py-2" />
          {!!modules.length && (
            <label className="flex items-center gap-2">
              Module
              <select className="rounded-lg border border-stone-300 bg-transparent px-3 py-2" value={activeModule} onChange={(event) => setModuleFilter(event.target.value)}>
                <option value="">All modules ({jobs.length})</option>
                {modules.map((value) => <option key={value} value={value}>{value} ({jobs.filter((job) => job.module === value).length})</option>)}
              </select>
            </label>
          )}
          {!!regions.length && (
            <label className="flex items-center gap-2">
              Region
              <select className="rounded-lg border border-stone-300 bg-transparent px-3 py-2" value={region} onChange={(event) => {
                setSelectedRegion(event.target.value);
                setSelectedJob("");
                setScheduleEditor(null);
                setRunEditor(null);
                setNotice(null);
              }}>
                {regions.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
          )}
        </div>
      </div>
      {notice && !editing && !choosing && <p role={notice.error ? "alert" : "status"}>{notice.text}</p>}
      {(regionsFailed || isError) && <p role="alert">Could not load background jobs. Check regional service availability and your access.</p>}
      {!regionsFailed && !isError && !jobs.length && <p>{isFetching || !regionData ? "Loading background jobs…" : "No jobs registered in this region."}</p>}
      {!!jobs.length && (
        <AeroDataGrid key={region} columns={jobColumns} data={visibleJobs} rowKey={row => row.key}
          prefsKey="control-background-jobs" exportFileName={"background-jobs-" + region}
          exportTitle={"Background jobs · " + region} emptyTitle="No jobs match these filters."
          actions actionColumnWidth={208} rowActions={rowActions} />
      )}
      {editing && (
        <JobScheduleDialog key={editing.key} job={editing} saving={savingSchedule}
          error={notice?.error ? notice.text : null} onEdit={() => setNotice(null)}
          onClose={() => { setNotice(null); setScheduleEditor(null); }}
          onSave={value => saveSchedule(editing.key, value)} />
      )}
      {choosing && (
        <JobRunDialog key={choosing.key} job={choosing} locations={ownRegion ? locations ?? [] : null}
          locationsFailed={ownRegion && locationsFailed} locationName={locationName} saving={requesting}
          error={notice?.error ? notice.text : null} onEdit={() => setNotice(null)}
          onClose={() => { setNotice(null); setRunEditor(null); }}
          onRun={parameters => runWith(choosing, parameters)}
          onRegularRun={() => { setRunEditor(null); update(choosing, true); }} />
      )}
      {job && <RunHistory key={region + "/" + job.key} region={region} job={job} locationName={locationName} onClose={() => setSelectedJob("")} />}
    </section>
  );
}
