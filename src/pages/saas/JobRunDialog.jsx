import { useEffect, useRef, useState } from "react";
import { FiCalendar, FiX } from "react-icons/fi";
import { runBody, runCoverage, runProblem } from "../../features/saas/jobRunParameters";
import "./JobScheduleDialog.css";

// locations: the parks of this region, or null when they are not known here
// (another region): then the location is entered by number.
export default function JobRunDialog({ job, locations, locationsFailed, locationName, saving, error, onRun, onRegularRun, onClose, onEdit }) {
  const dialog = useRef(null);
  const [draft, setDraft] = useState({ from: "", to: "", locationId: "" });
  const ledger = job.key === "ledger-sweep";
  const problem = runProblem(draft, ledger);
  const untouched = !draft.from && !draft.to && !draft.locationId;
  useEffect(() => { dialog.current.showModal(); }, []);

  const field = name => ({
    value: draft[name],
    onChange: event => { onEdit(); setDraft({ ...draft, [name]: event.target.value }); },
  });

  return (
    <dialog ref={dialog} className="job-schedule" aria-labelledby="job-run-title" aria-describedby="job-run-name"
      onClose={onClose} onCancel={event => { if (saving) event.preventDefault(); }}>
      <form onSubmit={event => {
        event.preventDefault();
        if (!saving && !problem) onRun(runBody(draft));
      }}>
        <header>
          <span className="js-clock"><FiCalendar aria-hidden="true" /></span>
          <div><h2 id="job-run-title">{ledger ? "Rebuild ledger postings" : "Run for past dates"}</h2><p id="job-run-name">{job.name}</p></div>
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
                {locations.filter(park => !ledger || [2, 3].includes(Number(park.locationId))).map(park => <option key={park.locationId} value={park.locationId}>{park.legalBusinessName}</option>)}
              </select>
              : <input inputMode="numeric" placeholder={ledger ? "2 for St. Catharines or 3 for Windsor" : "All locations, or a location number"} {...field("locationId")} />}
          </label>
          {locationsFailed && <p role="alert">Locations could not be loaded. Close and try again to choose one.</p>}
          <div className="js-summary" aria-live="polite">
            <strong>{problem || runCoverage(runBody(draft), locationName)}</strong>
            <p>{ledger ? "This replaces imported ledger entries for the selected period. Unresolved entries stay in place. Live payments are unchanged." : untouched ? "The figures for the chosen days are rebuilt from current records." :
              "Existing figures for these days are replaced. Long ranges can take a while."}</p>
          </div>
          {error && <p role="alert">{error}</p>}
        </fieldset>
        <footer>
          {ledger && <button type="button" className="js-cancel" disabled={saving || !untouched || job.running} onClick={onRegularRun}>Run hourly job</button>}
          <button type="button" className="js-cancel js-end" disabled={saving} onClick={() => dialog.current.close()}>Cancel</button>
          <button type="submit" className="js-save" disabled={saving || Boolean(problem)}>{saving ? "Starting…" : ledger ? "Rebuild" : "Run"}</button>
        </footer>
      </form>
    </dialog>
  );
}
