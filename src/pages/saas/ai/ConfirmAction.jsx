import { useEffect, useId, useRef, useState } from "react";
import { Confirm } from "./useConfirmAction";

export default function ConfirmAction({ children }) {
  const [prompt, setPrompt] = useState(null);
  const dialog = useRef(null);
  const id = useId();
  useEffect(() => {
    if (prompt) dialog.current.showModal();
  }, [prompt]);

  function ask(message, action = "Discard changes", cancel = "Keep editing") {
    return new Promise(resolve => setPrompt({ message, action, cancel, resolve }));
  }
  function finish(approved) {
    dialog.current.close();
    setPrompt(null);
    prompt.resolve(approved);
  }

  return <Confirm.Provider value={ask}>
    {children}
    <dialog className="ai-confirm" ref={dialog} aria-labelledby={id} aria-describedby={id + "-body"}
      onCancel={e => { e.preventDefault(); finish(false); }}>
      {prompt && <>
        <h2 id={id}>{prompt.action}?</h2>
        <p id={id + "-body"}>{prompt.message}</p>
        <footer>
          <button type="button" className="a-btn a-btn--ghost" onClick={() => finish(false)}>{prompt.cancel}</button>
          <button type="button" className="a-btn a-btn--primary" onClick={() => finish(true)}>{prompt.action}</button>
        </footer>
      </>}
    </dialog>
  </Confirm.Provider>;
}
