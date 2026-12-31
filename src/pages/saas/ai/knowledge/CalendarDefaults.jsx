import { useState } from "react";
import { useCalendarDefaultsQuery, useSaveCalendarDefaultsMutation } from "./knowledgeApi";

export default function CalendarDefaults({ busy, onBusy, onDirty }) {
  const { currentData, isError, refetch } = useCalendarDefaultsQuery();
  const [save] = useSaveCalendarDefaultsMutation();
  const [draft, setDraft] = useState(null);
  const [message, setMessage] = useState("");
  if (isError) return <button onClick={refetch}>Retry loading calendar defaults</button>;
  if (!currentData) return <p>Loading calendar defaults?</p>;
  const values = draft ?? currentData;

  function change(next) {
    const changed = next && Object.keys(next).some(key => next[key] !== currentData[key]);
    setDraft(changed ? next : null);
    onDirty(Boolean(changed));
    setMessage("");
  }

  async function submit() {
    onBusy(true);
    try {
      await save(draft).unwrap();
      await refetch().unwrap();
      change(null);
      setMessage("Global calendar defaults saved.");
    } catch {
      setMessage("Could not confirm the save. Check the defaults and retry.");
    } finally {
      onBusy(false);
    }
  }

  return <section className="ai-box space-y-4 text-sm">
    <h3>Calendar AI · Global defaults</h3>
    <p>Applies to all locations using global preferences, regardless of the location selected above.</p>
    <div className="ac-grid kb-scopes">
      {[["marketing","Annual marketing plan"], ["holidays","Annual holiday plan"]].map(([key,title]) =>
        <label key={key} className="flex items-center gap-3 rounded-xl border p-4">
          <input type="checkbox" checked={values[key]} disabled={busy}
            onChange={e => change({...values, [key]:e.target.checked})}/>
          {title}
        </label>)}
    </div>
    <p>Managers can override each option in CRM → Settings → Calendar AI. Agent access and permissions still apply. AI creates editable drafts only.</p>
    <div className="flex items-center gap-3">
      <button className="a-btn a-btn--primary" disabled={busy || !draft} onClick={submit}>Save global defaults</button>
      {draft && <button className="a-btn a-btn--ghost" disabled={busy} onClick={()=>change(null)}>Discard changes</button>}
      <span role="status">{message}</span>
    </div>
  </section>;
}
