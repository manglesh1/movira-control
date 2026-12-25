import { useEffect, useRef, useState } from "react";
import { FiClock, FiRefreshCcw, FiX } from "react-icons/fi";
import { cronShapeValid, describeSchedule, intervals, readSchedule, scheduleValue } from "../../features/saas/jobSchedule";
import "./JobScheduleDialog.css";

const modes = [...Object.keys(intervals), "Hourly", "Daily", "Custom"];
const minutes = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

function draftFor(value) {
  return { minute: "00", time: "09:00", custom: value, ...readSchedule(value) };
}

export default function JobScheduleDialog({ job, saving, error, onSave, onClose, onEdit }) {
  const dialog = useRef(null);
  const [draft, setDraft] = useState(() => draftFor(job.schedule));
  const [reset, setReset] = useState(false);
  const { mode, every, minute, time, custom } = draft;
  const value = reset ? job.defaultSchedule : scheduleValue(draft);
  const invalid = mode === "Custom" && !cronShapeValid(value);
  const unchanged = !reset && value === scheduleValue(draftFor(job.schedule));
  useEffect(() => {
    dialog.current.showModal();
    dialog.current.querySelector('.js-modes [aria-pressed="true"]')?.focus();
  }, []);

  function edit(changes) {
    onEdit();
    setReset(false);
    setDraft({ ...draft, ...changes });
  }

  function selectMode(next) {
    if (next === mode) return;
    if (next === "Custom") return edit({ mode: next, custom: value });
    const options = intervals[next];
    edit({ mode: next, every: options?.includes(every) ? every : 5 });
  }

  return (
    <dialog ref={dialog} className="job-schedule" aria-labelledby="schedule-title" aria-describedby="schedule-job"
      onClose={onClose} onCancel={event => { if (saving) event.preventDefault(); }}>
      <form onSubmit={event => {
        event.preventDefault();
        if (!saving && !invalid && !unchanged && value) onSave(reset ? null : value);
      }}>
        <header>
          <span className="js-clock"><FiClock aria-hidden="true" /></span>
          <div><h2 id="schedule-title">Edit schedule</h2><p id="schedule-job">{job.name}</p></div>
          <button className="js-close" type="button" aria-label="Close schedule editor" disabled={saving}
            onClick={() => dialog.current.close()}><FiX /></button>
        </header>
        <fieldset disabled={saving}>
          <legend>Frequency</legend>
          <div className="js-modes" role="group" aria-label="Frequency">
            {modes.map(item => <button key={item} type="button" aria-pressed={mode === item}
              onClick={() => selectMode(item)}>{item}</button>)}
          </div>
          {intervals[mode] && <div className="js-options" role="group" aria-label={"Interval in " + mode.toLowerCase()}>
            {intervals[mode].map(n => <button type="button" key={n} aria-pressed={n === every}
              onClick={() => edit({ every: n })}>{n} {mode === "Seconds" ? "sec" : "min"}</button>)}
          </div>}
          {mode === "Hourly" && <label>Minute of each hour
            <select value={minute} onChange={event => edit({ minute: event.target.value })}>
              {minutes.map(m => <option key={m} value={m}>:{m}</option>)}
            </select>
          </label>}
          {mode === "Daily" && <label>Run at
            <input type="time" required value={time} onChange={event => edit({ time: event.target.value })} />
          </label>}
          {mode === "Custom" && <label>Cron expression
            <input className="js-cron" value={custom} onChange={event => edit({ custom: event.target.value })}
              required maxLength={120} spellCheck={false} aria-invalid={invalid} aria-describedby="cron-help" />
            <small id="cron-help">Use five fields, or six with seconds first. Example: */10 * * * *</small>
          </label>}
          <div className="js-summary" aria-live="polite">
            <strong>{invalid ? "Check the cron expression" : reset ? "Default · " + describeSchedule(value) : describeSchedule(value)}</strong>
            <p>{unchanged ? (job.defaultSchedule === job.schedule ? "Current schedule · Default" :
              "Default · " + describeSchedule(job.defaultSchedule)) : "Current schedule · " + describeSchedule(job.schedule)}</p>
            {(mode === "Daily" || mode === "Hourly" || mode === "Custom") && <p>Times use the worker’s time zone.</p>}
          </div>
          {error && <p role="alert">{error}</p>}
        </fieldset>
        <footer>
          <button type="button" className="js-reset" disabled={saving || reset}
            title={"Default: " + describeSchedule(job.defaultSchedule)}
            onClick={() => { onEdit(); setDraft(draftFor(job.defaultSchedule)); setReset(true); }}>
            <FiRefreshCcw aria-hidden="true" /> Restore default
          </button>
          <button type="button" className="js-cancel" disabled={saving} onClick={() => dialog.current.close()}>Cancel</button>
          <button type="submit" className="js-save" disabled={saving || invalid || unchanged || !value}>
            {saving ? "Saving…" : "Save schedule"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
