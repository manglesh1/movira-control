import { useRef, useState } from "react";
import {
  FiPlus,
  FiCreditCard,
  FiAlertTriangle,
} from "react-icons/fi";
import { api } from "../api";
import { Button, Input, Spinner, Badge, Modal } from "./ui";

export default function LegacyPosCardTree({ locationId, tree, busy, error, run }) {
  const { enrollment, provider, routed, terminals = [], unassignedReaders = [] } = tree;
  const readers = [
    ...unassignedReaders,
    ...terminals.flatMap(terminal => terminal.readers || []),
  ];
  const supported = enrollment === "cloud-readers" || enrollment === "tid-per-till";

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
        <ReaderRows readers={readers} />
      )}
    </section>
  );
}

function ReaderRows({ readers }) {
  return (
    <div className="control-terminal-readers control-location-reader-list">
      <div className="control-terminal-reader-columns" aria-hidden="true">
        <span>Reader</span><span>Serial number</span><span>Status</span>
      </div>
      {readers.map(reader => {
        const active = reader.isActive !== false;
        return (
          <div key={reader.terminalId} className="control-terminal-reader-line">
            <div className="control-terminal-reader-name">
              <FiCreditCard aria-hidden="true" />
              <div>
                <strong>{reader.displayName}</strong>
                <small>{[reader.model, reader.providerTerminalId && `TID ${reader.providerTerminalId}`, reader.registerId].filter(Boolean).join(" · ")}</small>
              </div>
            </div>
            <div className="control-terminal-reader-serial">
              <span className="control-terminal-mobile-label">Serial</span>
              <code>{reader.serialNumber || "Missing serial number"}</code>
            </div>
            <div className="control-terminal-reader-status">
              <Badge tone={active ? "green" : "neutral"}>{active ? "Active" : "Inactive"}</Badge>
              {reader.simulated && <Badge tone="blue">Simulator</Badge>}
              {reader.busy && <Badge tone="amber">Payment pending</Badge>}
            </div>
          </div>
        );
      })}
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
