import { useEffect, useRef, useState } from "react";
import { FiCalendar, FiX } from "react-icons/fi";
import { runDraft, runBody, runCoverage, runProblem } from "../../features/saas/jobRunParameters";
import "./JobScheduleDialog.css";

// locations: the parks of this region, or null when they are not known here
// (another region): then the location is entered by number.
export default function JobRunDialog({ job, locations, locationsFailed, locationName, saving, error, onRun, onRegularRun, onClose, onEdit }) {
  const dialog = useRef(null);
  const [draft, setDraft] = useState({ from: "", to: "", locationId: "", basis: "both", mode: "post" });
  const ledger = job.key === "ledger-sweep";
  const [batchSize, setBatchSize] = useState("500");
  const imported = ledger && locations?.find(park => String(park.locationId) === draft.locationId)?.importedLedger;
  const [batchDays, setBatchDays] = useState("7");
  const parameters = runDraft(job.key, draft, batchSize, batchDays);
  const problem = runProblem(parameters, ledger);
  const untouched = !draft.from && !draft.to && !draft.locationId && draft.mode === "post" && draft.basis === "both" && batchSize === "500" && batchDays === "7";
  useEffect(() => { dialog.current.showModal(); }, []);

  const field = name => ({
    value: draft[name],
    onChange: event => { onEdit(); if (name === "from" && !event.target.value) setBatchDays("7"); setDraft({ ...draft, [name]: event.target.value }); },
  });

  return (
    <dialog ref={dialog} className="job-schedule" aria-labelledby="job-run-title" aria-describedby="job-run-name"
      onClose={onClose} onCancel={event => { if (saving) event.preventDefault(); }}>
      <form onSubmit={event => {
        event.preventDefault();
        if (!saving && !problem) onRun(runBody(parameters));
      }}>
        <header>
          <span className="js-clock"><FiCalendar aria-hidden="true" /></span>
          <div><h2 id="job-run-title">{ledger ? "Rebuild ledger postings" : "Run with parameters"}</h2><p id="job-run-name">{job.name}</p></div>
          <button className="js-close" type="button" aria-label="Close" disabled={saving}
            onClick={() => dialog.current.close()}><FiX /></button>
        </header>
        <fieldset disabled={saving}>
          <div className="js-dates">
            <label>From<input type="date" min="2000-01-01" {...field("from")} /></label>
            <label>To<input type="date" min={draft.from || "2000-01-01"} {...field("to")} /></label>
          </div>
          <small>{ledger ? "Both dates are included, using the park’s local time." : "Leave To empty to run up to today. Dates use each location’s time zone."}</small>
          <label className="js-location">Location
            {locations
              ? <select {...field("locationId")}>
                <option value="">{ledger ? "Select a location" : "All locations"}</option>
                {locations.map(park => <option key={park.locationId} value={park.locationId}>{park.legalBusinessName}</option>)}
              </select>
              : <input inputMode="numeric" placeholder={ledger ? "Location number" : "All locations, or a location number"} {...field("locationId")} />}
          </label>
          {parameters.basis && <div className="js-dates js-location">
            <label>{ledger ? "Accounting basis" : "Ledger totals basis"}<select {...field("basis")}>
              <option value="both">{ledger ? "Both (Cash then Accrual)" : "Both"}</option>
              <option value="cash">Cash only</option>
              <option value="accrual">Accrual only</option>
            </select></label>
            {ledger && <label>Run mode<select {...field("mode")}>
              <option value="post">Post entries</option>
              <option value="preview">Dry run</option>
            </select></label>}
          </div>}
          {!ledger && <label className="js-location">Batch size (days)
            <input type="number" min="1" max="7" step="1" required disabled={!draft.from} value={batchDays}
              onChange={event => { onEdit(); setBatchDays(event.target.value); }} />
            <small>{draft.from ? "Each batch covers up to 7 days per location." : "Choose a start date to set the batch size."}</small>
          </label>}
          {ledger && <label className="js-location">Batch size (bookings)
            <input type="number" min="1" max="500" step="1" required value={batchSize}
              onChange={event => { onEdit(); setBatchSize(event.target.value); }} />
          </label>}
          {locationsFailed && <p role="alert">Locations could not be loaded. Close and try again to choose one.</p>}
          <div className="js-summary" aria-live="polite">
            <strong>{problem || runCoverage(runBody(parameters), locationName)}</strong>
            <p>{ledger ? (parameters.dryRun ? "Preview only. No postings or analytics changes are saved." : "Each batch commits separately. Payments stay unchanged.") + (!imported && draft.basis !== "cash" ? " Select the full ledger period through today for native accrual." : "") : untouched ? "The figures for the chosen days are rebuilt from current records." :
              "Existing figures for these days are replaced. Long ranges can take a while."}</p>
          </div>
          {error && <p role="alert">{error}</p>}
        </fieldset>
        <footer>
          <button type="button" className="js-cancel" disabled={saving || !untouched || job.running} onClick={onRegularRun}>{ledger ? "Run hourly job" : "Run usual job"}</button>
          <button type="button" className="js-cancel js-end" disabled={saving} onClick={() => dialog.current.close()}>Cancel</button>
          <button type="submit" className="js-save" disabled={saving || Boolean(problem)}>{saving ? "Starting…" : ledger ? (parameters.dryRun ? "Run preview" : "Post ledger") : "Run"}</button>
        </footer>
      </form>
    </dialog>
  );
}
