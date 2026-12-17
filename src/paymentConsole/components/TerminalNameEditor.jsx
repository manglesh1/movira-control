import { useRef, useState } from "react";
import { FiEdit2 } from "react-icons/fi";
import { Button, Input } from "./ui";

export default function TerminalNameEditor({ name, disabled, onSave, children }) {
  const [draft, setDraft] = useState(null);
  const editButton = useRef(null);
  const close = () => {
    setDraft(null);
    requestAnimationFrame(() => editButton.current?.focus());
  };

  return (
    <>
      <div className="control-terminal-actions">
        <Button ref={editButton} type="button" variant="outline" size="sm" disabled={disabled || draft !== null}
          aria-expanded={draft !== null} aria-label={`Edit terminal ${name}`} onClick={() => setDraft(name)}>
          <FiEdit2 aria-hidden="true" /> Edit
        </Button>
        {children}
      </div>
      {draft !== null && (
        <form className="control-terminal-name-form" onSubmit={async event => {
          event.preventDefault();
          if (disabled || !draft.trim() || draft.trim() === name.trim()) return;
          if (await onSave(draft.trim())) close();
        }} onKeyDown={event => {
          if (event.key === "Escape" && !disabled) close();
        }}>
          <label>Terminal name
            <Input value={draft} onChange={event => setDraft(event.target.value)}
              autoFocus required maxLength={120} disabled={disabled} />
          </label>
          <div className="control-terminal-actions">
            <Button type="submit" size="sm" disabled={disabled || !draft.trim() || draft.trim() === name.trim()}>Save name</Button>
            <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={close}>Cancel</Button>
          </div>
        </form>
      )}
    </>
  );
}
