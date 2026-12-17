// Venue → Terminal → Reader tree for POS card payments.
//
// A venue has many Terminals (tills / checkout stations); each Terminal has one
// or more Readers (the physical card machine — a Stripe reader or a Nuvei TID),
// one marked default for charges. Backed by:
//   GET    /payments/config/locations/:locationId/pos-tree
//   POST   /payments/config/locations/:locationId/readers
//   PATCH  /payments/config/readers/:terminalId   (rename / set default)
//   DELETE /payments/config/readers/:terminalId
//   POST   /pos/devices                           (create a Terminal/till)
//   POST   /pos/devices/:id/regenerate-pairing-code
import { useRef, useState } from "react";
import { appConfirm } from "../../services/appDialog";
import {
  FiCpu,
  FiEdit2,
  FiPlus,
  FiStar,
  FiTrash2,
  FiCreditCard,
  FiRefreshCw,
  FiAlertTriangle,
} from "react-icons/fi";
import { api } from "../api";
import { Button, Input, Spinner, Badge, Modal } from "./ui";
import TerminalNameEditor from "./TerminalNameEditor";

export default function LegacyPosCardTree({ locationId, tree, busy, error, run, renameTerminal }) {
  const { enrollment, provider, routed, terminals = [], unassignedReaders = [] } = tree;
  const readers = [
    ...unassignedReaders.map(reader => ({ reader, terminal: null })),
    ...terminals.flatMap(terminal => (terminal.readers || []).map(reader => ({ reader, terminal }))),
  ];
  const supported = enrollment === "cloud-readers" || enrollment === "tid-per-till";
  const [addingTerminal, setAddingTerminal] = useState(false);

  return (
    <section className="control-terminal-panel" aria-labelledby="control-terminals-heading">
      <header className="control-reader-header">
        <div className="control-terminal-heading">
          <span className="control-terminal-icon"><FiCreditCard aria-hidden="true" /></span>
          <div>
            <h3 id="control-terminals-heading">Location card readers</h3>
            <span>{readers.length} {readers.length === 1 ? "reader" : "readers"}{provider ? ` · ${provider === "nuvei" ? "Nuvei" : provider}` : ""}</span>
          </div>
        </div>
        {routed && supported && <AddReader locationId={locationId} enrollment={enrollment} adapterKey={tree.readerAdapterKey} busy={busy} error={error} run={run} />}
      </header>

      {error && <p role="alert" className="control-terminal-alert control-reader-error"><FiAlertTriangle aria-hidden="true" />{error}</p>}

      {!routed ? (
        <p className="control-terminal-alert"><FiAlertTriangle aria-hidden="true" /> Configure a POS payment route before adding card readers.</p>
      ) : !supported ? (
        <p className="control-terminal-alert">{provider || "This provider"} has no card-present support.</p>
      ) : readers.length === 0 ? (
        <p className="control-terminal-alert">No readers registered. Add a reader here, then assign it in the location's Admin POS settings.</p>
      ) : (
        <ReaderRows records={readers} locationId={locationId} enrollment={enrollment} busy={busy} run={run} />
      )}

      <header className="control-reader-header control-location-pos-heading">
        <h3>POS terminals</h3>
        <Button type="button" variant="outline" size="sm" onClick={() => setAddingTerminal(true)} disabled={busy || addingTerminal} aria-expanded={addingTerminal}>
          <FiPlus aria-hidden="true" /> Add terminal
        </Button>
      </header>
      {addingTerminal && <AddTerminal locationId={locationId} busy={busy} run={run} onClose={() => setAddingTerminal(false)} />}
      {terminals.length > 0 ? (
        <div className="control-terminal-list">
          {terminals.map(terminal => (
            <TerminalRow key={terminal.posDeviceId} locationId={locationId} terminal={terminal}
              busy={busy} run={run} renameTerminal={renameTerminal} />
          ))}
        </div>
      ) : <p className="control-terminal-alert">No POS terminals at this location.</p>}
    </section>
  );
}

function AddTerminal({ locationId, busy, run, onClose }) {
  const [name, setName] = useState("");

  return (
    <form className="control-terminal-name-form" onSubmit={async event => {
      event.preventDefault();
      if (!name.trim() || busy) return;
      if (await run(() => api.createTerminal({ locationId, name: name.trim() }))) onClose();
    }}>
      <label>Terminal name
        <Input value={name} onChange={event => setName(event.target.value)} placeholder="Front desk"
          autoFocus required maxLength={120} disabled={busy} />
      </label>
      <div className="control-terminal-actions">
        <Button type="submit" size="sm" disabled={busy || !name.trim()}>Create terminal</Button>
        <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={busy}>Cancel</Button>
      </div>
    </form>
  );
}

function TerminalRow({ locationId, terminal, busy, run, renameTerminal }) {
  const readers = terminal.readers || [];

  return (
    <article className="control-terminal-card">
      <div className="control-terminal-card-header">
        <div className="control-terminal-heading">
          <span className="control-terminal-icon"><FiCpu aria-hidden="true" /></span>
          <div>
            <h4>{terminal.name}</h4>
            <div className="control-terminal-meta">
              <span>Terminal #{terminal.posDeviceId}</span>
              {terminal.pairingCode && <span>Pairing code <code>{terminal.pairingCode}</code></span>}
              <Badge tone={terminal.isActive === false ? "neutral" : "green"}>{terminal.isActive === false ? "Inactive" : "Active"}</Badge>
            </div>
          </div>
        </div>
        <TerminalNameEditor name={terminal.name} disabled={busy} onSave={name => renameTerminal(terminal, name)}>
          <Button type="button" variant="outline" size="sm" disabled={busy || readers.some(reader => reader.busy)}
            onClick={async () => {
              const isActive = terminal.isActive === false;
              if (isActive || await appConfirm({ title: "Deactivate POS terminal?", message: "This terminal will need to be paired again before staff can use it.", confirmLabel: "Deactivate terminal" })) {
                await run(() => api.updateTerminal(terminal.posDeviceId, { locationId, isActive }));
              }
            }}>
            {terminal.isActive === false ? "Activate" : "Deactivate"}
          </Button>
          <Button type="button" variant="ghost" size="sm" title="Regenerate pairing code" aria-label={`Regenerate pairing code for ${terminal.name}`}
            disabled={busy} onClick={() => run(() => api.regenerateTerminalPairing(terminal.posDeviceId, locationId))}>
            <FiRefreshCw aria-hidden="true" />
          </Button>
        </TerminalNameEditor>
      </div>
    </article>
  );
}

function ReaderRows({ records, locationId, enrollment, busy, run }) {
  const [editingReader, setEditingReader] = useState(null);
  return (
    <div className="control-terminal-readers control-location-reader-list">
      <div className="control-terminal-reader-columns" aria-hidden="true">
        <span>Reader / POS station</span><span>Serial number</span><span>Status</span><span>Actions</span>
      </div>
      {records.map(({ reader, terminal }) => {
        const active = reader.isActive !== false;
        const removeBlocked = reader.deleteBlockedReason ||
          (reader.busy ? "Resolve the pending payment first." : active && terminal && terminal.isActive !== false ? "Deactivate this reader before removing it." : "");
        return (
          <div key={reader.terminalId} className="control-terminal-reader-line">
            <div className="control-terminal-reader-name">
              <FiCreditCard aria-hidden="true" />
              <div>
                <strong>{reader.displayName}</strong>
                <small>{terminal?.name || "Unassigned"}</small>
                <small>{[reader.model, reader.providerTerminalId && `TID ${reader.providerTerminalId}`, reader.registerId].filter(Boolean).join(" · ")}</small>
              </div>
            </div>
            <div className="control-terminal-reader-serial">
              <span className="control-terminal-mobile-label">Serial</span>
              <code>{reader.serialNumber || "Missing serial number"}</code>
            </div>
            <div className="control-terminal-reader-status">
              <Badge tone={active ? "green" : "neutral"}>{active ? "Active" : "Inactive"}</Badge>
              {reader.isDefault && <Badge tone="brand"><FiStar aria-hidden="true" /> Default</Badge>}
              {reader.simulated && <Badge tone="blue">Simulator</Badge>}
              {reader.busy && <Badge tone="amber">Payment pending</Badge>}
            </div>
            <div className="control-terminal-reader-actions">
              <Button type="button" variant="outline" size="sm" aria-label={`Edit reader ${reader.displayName}`} disabled={busy || reader.busy}
                onClick={() => setEditingReader(reader)}><FiEdit2 aria-hidden="true" /> Edit</Button>
              <Button type="button" variant="ghost" size="sm" disabled={busy || reader.busy} onClick={async () => {
                if (!active || await appConfirm({
                  title: "Deactivate card reader?",
                  message: `${reader.displayName} will stop accepting new payments. Choose another default if this POS uses it.`,
                  confirmLabel: "Deactivate reader",
                })) await run(() => api.updateReader(reader.terminalId, { locationId, isActive: !active }));
              }}>{active ? "Deactivate" : "Activate"}</Button>
              {terminal && !reader.isDefault && <Button type="button" variant="ghost" size="sm" title="Make default"
                aria-label={`Make ${reader.displayName} the default reader`} disabled={busy || reader.busy || !active}
                onClick={() => run(() => api.updateReader(reader.terminalId, { locationId, makeDefault: true }))}>
                <FiStar aria-hidden="true" />
              </Button>}
              <Button type="button" variant="ghost" size="sm" title={removeBlocked || "Remove reader"}
                aria-label={`Remove reader ${reader.displayName}`} disabled={busy || Boolean(removeBlocked)}
                onClick={async () => {
                  if (await appConfirm({ title: `Remove reader "${reader.displayName}"?`, message: "This reader will no longer be available for payments.", confirmLabel: "Remove" })) {
                    await run(() => api.removeReaderRow(reader.terminalId, locationId));
                  }
                }}>
                <FiTrash2 aria-hidden="true" className="text-[var(--err)]" />
              </Button>
              {removeBlocked && <small className="control-terminal-reader-lock">{removeBlocked}</small>}
            </div>
          </div>
        );
      })}
      {editingReader && <EditReader key={editingReader.terminalId} reader={editingReader} locationId={locationId}
        isNuvei={enrollment === "tid-per-till"} busy={busy} run={run} onClose={() => setEditingReader(null)} />}
    </div>
  );
}

const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

function AddReader({ locationId, enrollment, adapterKey, busy, error, run }) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [model, setModel] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [tid, setTid] = useState("");
  const [registerId, setRegisterId] = useState("");
  const [authKey, setAuthKey] = useState("");
  const [code, setCode] = useState("");
  const [bridgeEndpoint, setBridgeEndpoint] = useState("");
  const nameInput = useRef(null);
  const isNuvei = enrollment === "tid-per-till";
  const localBridge = adapterKey === "nuvei.terminal";

  // Nuvei's provider sandbox simulator is enrolled exactly like hardware: it
  // needs the Nuvei-issued TID, Register ID and Register Auth Key. The removed
  // AeroSports emulator must not be offered as a credential-free shortcut.
  const authKeyValid = localBridge || !authKey.trim() || UUID_RE.test(authKey.trim());
  const canSave = label.trim() && serialNumber.trim() && (isNuvei
    ? tid.trim() && (localBridge ? bridgeEndpoint.trim() : registerId.trim() && authKey.trim() && authKeyValid)
    : code.trim());

  async function add(keepOpen) {
    if (!canSave || busy) return;
    const saved = await run(() =>
      api.addReader({
        locationId: locationId,
        label: label.trim(),
        model: model.trim() || undefined,
        serialNumber: serialNumber.trim(),
        deviceKind: "real",
        providerTerminalId: isNuvei && tid.trim() ? tid.trim() : undefined,
        registerId: isNuvei && registerId.trim() ? registerId.trim() : undefined,
        registerAuthKey: isNuvei && !localBridge ? authKey.trim() : undefined,
        bridgeEndpoint: localBridge ? bridgeEndpoint.trim() : undefined,
        bridgeAuthToken: localBridge && authKey.trim() ? authKey.trim() : undefined,
        registrationCode: !isNuvei && code.trim() ? code.trim() : undefined,
      })
    );
    if (!saved) return;
    setLabel("");
    setModel("");
    setSerialNumber("");
    setTid("");
    setRegisterId("");
    setAuthKey("");
    setCode("");
    setBridgeEndpoint("");
    setOpen(keepOpen);
    if (keepOpen) requestAnimationFrame(() => nameInput.current?.focus());
  }

  return <>
    <Button type="button" size="sm" onClick={() => setOpen(true)} disabled={busy || open}>
      <FiPlus aria-hidden="true" /> Add reader
    </Button>
    {open && <Modal open title="Add location reader" subtitle="Assign this reader later in Admin → POS Terminals."
      onClose={busy ? undefined : () => setOpen(false)} maxWidth="max-w-2xl">
    <form className="control-terminal-reader-form" onSubmit={event => {
      event.preventDefault();
      add(event.nativeEvent.submitter?.value === "another");
    }}>
      <div className="control-terminal-reader-fields">
        <label>Reader name<Input ref={nameInput} autoFocus required disabled={busy} maxLength={120} value={label} onChange={event => setLabel(event.target.value)} /></label>
        <label>Serial number<Input required disabled={busy} maxLength={120} value={serialNumber} onChange={event => setSerialNumber(event.target.value)} /></label>
        <label>Model <span>(optional)</span><Input disabled={busy} maxLength={120} value={model} onChange={event => setModel(event.target.value)} /></label>
        {isNuvei ? (
          <>
            <label>Terminal ID (TID)<Input required disabled={busy} maxLength={120} value={tid} onChange={event => setTid(event.target.value)} /></label>
            {localBridge ? <>
              <label>Bridge endpoint<Input required disabled={busy} type="url" value={bridgeEndpoint} onChange={event => setBridgeEndpoint(event.target.value)} /></label>
              <label>Bridge token (optional)<Input disabled={busy} type="password" autoComplete="new-password" value={authKey} onChange={event => setAuthKey(event.target.value)} /></label>
            </> : <>
              <label>Register ID<Input required disabled={busy} maxLength={120} value={registerId} onChange={event => setRegisterId(event.target.value)} /></label>
              <label>Register Auth Key<Input required disabled={busy} type="password" autoComplete="new-password" value={authKey}
                aria-invalid={!authKeyValid} onChange={event => setAuthKey(event.target.value)} /></label>
            </>}
          </>
        ) : <label>Stripe registration code<Input required disabled={busy} value={code} onChange={event => setCode(event.target.value)} /></label>}
      </div>
      {isNuvei && !localBridge && <p className="control-reader-connectivity-note">Use the Nuvei Register Auth Key for the POS. The Terminal Auth Key belongs on the card reader.</p>}
      {!authKeyValid && <p role="alert" className="control-reader-error">Enter the complete Register Auth Key UUID.</p>}
      {error && <p role="alert" className="control-reader-error">{error}</p>}
      <div className="control-terminal-actions">
        <Button type="submit" size="sm" disabled={busy || !canSave}>{busy ? <Spinner /> : "Save reader"}</Button>
        <Button type="submit" variant="outline" size="sm" value="another" disabled={busy || !canSave}>Save &amp; add another</Button>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
    </Modal>}
  </>;
}

function EditReader({ reader, locationId, isNuvei, busy, run, onClose }) {
  const [draft, setDraft] = useState({ displayName: reader.displayName || "", model: reader.model || "",
    serialNumber: reader.serialNumber || "", providerTerminalId: reader.providerTerminalId || "",
    registerId: reader.registerId || "", registerAuthKey: "" });
  const set = (field, value) => setDraft(current => ({ ...current, [field]: value }));
  const keyValid = !draft.registerAuthKey.trim() || UUID_RE.test(draft.registerAuthKey.trim());
  const valid = draft.displayName.trim() && draft.serialNumber.trim() && (!isNuvei || (draft.providerTerminalId.trim() && draft.registerId.trim() && keyValid));
  async function save(event) {
    event.preventDefault();
    if (!valid || busy) return;
    const body = { locationId, displayName: draft.displayName.trim(), model: draft.model.trim(), serialNumber: draft.serialNumber.trim() };
    if (isNuvei) {
      body.providerTerminalId = draft.providerTerminalId.trim();
      body.registerId = draft.registerId.trim();
      if (draft.registerAuthKey.trim()) body.registerAuthKey = draft.registerAuthKey.trim();
    }
    if (await run(() => api.updateReader(reader.terminalId, body))) onClose();
  }
  return <form onSubmit={save} aria-label={`Edit reader ${reader.displayName}`} className="control-terminal-reader-form">
    <h4 className="font-semibold">Edit reader</h4>
    <fieldset disabled={busy} className="control-terminal-reader-fields">
      <label>Reader name<Input required maxLength={120} value={draft.displayName} onChange={event => set("displayName", event.target.value)} /></label>
      <label>Model<Input maxLength={120} value={draft.model} onChange={event => set("model", event.target.value)} /></label>
      <label>Serial number<Input required maxLength={120} value={draft.serialNumber} onChange={event => set("serialNumber", event.target.value)} /></label>
      {isNuvei && <>
        <label>Terminal ID (TID)<Input required maxLength={120} value={draft.providerTerminalId} onChange={event => set("providerTerminalId", event.target.value)} /></label>
        <label>Register ID<Input required maxLength={120} value={draft.registerId} onChange={event => set("registerId", event.target.value)} /></label>
        <label>New Register Auth Key (optional)<Input type="password" autoComplete="new-password" value={draft.registerAuthKey} onChange={event => set("registerAuthKey", event.target.value)} aria-invalid={!keyValid} /></label>
      </>}
    </fieldset>
    {isNuvei && <p className="text-xs text-[var(--text-muted)]">Leave the auth key blank to keep the saved key. Enter a complete UUID only when replacing it.</p>}
    {!keyValid && <p role="alert" className="text-xs text-[var(--err)]">Register Auth Key must be a complete UUID.</p>}
    <div className="flex gap-2"><Button type="submit" size="sm" disabled={busy || !valid}>{busy ? "Saving..." : "Save reader"}</Button>
      <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button></div>
  </form>;
}
