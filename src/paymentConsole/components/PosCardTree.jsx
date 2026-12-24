import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiPlus, FiTrash2, FiEdit2, FiCreditCard, FiRefreshCw, FiX } from "react-icons/fi";
import { api } from "../api";
import { Button, Input, Badge } from "./ui";
import { appConfirm } from "../../services/appDialog";
import "./PosCardTree.css";
import { ReaderTerminalRouting, readerRoutingPatch } from "./ReaderTerminalRouting";
import LegacyPosCardTree from "./LegacyPosCardTree";

const emptyDraft = { label: "", model: "", serialNumber: "", providerTerminalId: "", registerId: "", registerAuthKey: "", registrationCode: "", bridgeEndpoint: "", bridgeAuthToken: "", terminalMid: "", terminalCloudUrl: "" };

function TerminalCloudSettings({ gateway, disabled, onSave }) {
  const [mid, setMid] = useState(gateway.terminalMid || "");
  const [url, setUrl] = useState(gateway.terminalCloudUrl || "");
  const changed = !gateway.configuredAtPark || mid.trim() !== (gateway.terminalMid || "") || url.trim() !== (gateway.terminalCloudUrl || "");
  return <form className="control-reader-cloud" onSubmit={async event => {
    event.preventDefault();
    if (disabled || !changed) return;
    await onSave({ terminalMid: mid.trim(), terminalCloudUrl: url.trim(), mode: gateway.mode });
  }}>
    <header className="control-reader-header">
      <div className="control-terminal-heading">
        <span className="control-terminal-icon"><FiCreditCard aria-hidden="true" /></span>
        <div><h3>Nuvei terminal cloud</h3><span>{gateway.configuredAtPark ? "Park default" : "Using existing gateway settings"}</span></div>
      </div>
      <div className="control-reader-actions">
        <Badge tone="neutral">{gateway.mode}</Badge>
        <Badge tone={gateway.status === "active" ? "green" : "neutral"}>{gateway.status}</Badge>
      </div>
    </header>
    <fieldset disabled={disabled} className="control-reader-cloud-fields">
      <label>In-person MID<Input required maxLength={120} value={mid} onChange={event => setMid(event.target.value)} autoComplete="off" /></label>
      <label>In-person Cloud URL<Input required type="url" value={url} onChange={event => setUrl(event.target.value)} autoComplete="off" /></label>
      <Button type="submit" title={!mid.trim() || !url.trim() ? "In-person MID and Cloud URL are required" : !changed ? "No unsaved changes" : "Save terminal gateway settings"} disabled={!changed || !mid.trim() || !url.trim()}>Save cloud settings</Button>
    </fieldset>
    {!gateway.terminalMid && <p className="control-reader-connectivity-note">In-person MID not configured. Legacy merchant settings may still be used for payments; Nuvei must confirm the correct card-present MID.</p>}
  </form>;
}

export default function PosCardTree({ locationId, onConfigurePos }) {
  return <>
    <ParkReaderInventory key={locationId} locationId={locationId} onConfigurePos={onConfigurePos} />
    <TerminalResponses key={"codes-"+locationId} locationId={locationId} />
  </>;
}

function TerminalResponses({ locationId }) {
  const [rows,setRows] = useState(null);
  const [canDefine,setCanDefine] = useState(false);
  const [missing,setMissing] = useState(false);
  const [saving,setSaving] = useState(false);
  const [saveError,setSaveError] = useState("");
  const define = async (event,row) => {
    event.preventDefault();
    const meaning = event.currentTarget.elements.meaning.value.trim();
    if (!meaning || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      await api.defineTerminalCode(locationId,row,meaning);
      setRows(current=>current.map(item=>item===row ? {...item,description:meaning} : item));
    } catch { setSaveError("Could not save. Refresh to check whether another administrator defined this code."); }
    finally { setSaving(false); }
  };
  const [provider,setProvider] = useState("all");
  const [search,setSearch] = useState("");
  const [failed,setFailed] = useState(false);
  const [loading,setLoading] = useState(false);
  const load = async () => {
    if (loading) return;
    setLoading(true);
    setFailed(false);
    try {
      const catalog = await api.getTerminalCodes(locationId);
      setCanDefine(catalog.canDefine === true);
      setRows(catalog.responses ?? catalog.nuvei.map(item=>({...item,provider:"nuvei"})));
    } catch { setFailed(true); }
    finally { setLoading(false); }
  };
  const visible = rows?.filter(row => (!missing || !row.description) && (provider === "all" || row.provider === provider) &&
    [row.provider,row.kind,row.code,row.description,...row.leadsTo].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  return <details className="terminal-response-codes" onToggle={event=>{if(event.currentTarget.open) load();}}>
    <summary>Terminal response codes</summary>
    {loading && <p role="status">Loading codes…</p>}
    {failed && <p role="alert">Could not load codes. <button type="button" onClick={load}>Retry</button></p>}
    {visible && <>
      <div className="response-filters">
        <label><input type="checkbox" checked={missing} onChange={e=>setMissing(e.target.checked)} /> Missing meaning</label>
        <button type="button" disabled={loading} onClick={load}>Refresh</button>
        <select aria-label="Provider" value={provider} onChange={e=>setProvider(e.target.value)}>
          <option value="all">All providers</option><option value="nuvei">Nuvei</option><option value="pax">PAX</option>
        </select>
        <input type="search" placeholder="Search code or meaning" aria-label="Search code or meaning" value={search} onChange={e=>setSearch(e.target.value)} />
      </div>
      {saveError && <p role="alert">{saveError}</p>}
      <table aria-label="Terminal response codes"><thead><tr>
        <th>Provider</th><th>Type</th><th>Code</th><th>Meaning</th><th>Possible Cashier outcomes</th>
      </tr></thead><tbody>{visible.map(row=><tr key={[row.provider,row.kind,row.key].join("/")}>
        <td>{row.provider==="pax"?"PAX":"Nuvei"}</td><td>{row.kind==="host"?"Host":"Terminal"}</td><td><code>{row.code}</code></td>
        <td>{row.description || (canDefine ? <form onSubmit={event=>define(event,row)}>
          <input name="meaning" aria-label={"Meaning for "+row.code} placeholder="Meaning not defined" required maxLength={300} />
          <button type="submit" disabled={saving}>Save</button>
        </form> : "Meaning not defined")}</td><td>{row.leadsTo.map(code=>code.replaceAll("_"," ")).join(", ") || "—"}</td>
      </tr>)}</tbody></table>
      {!visible.length && <p>No matching response codes.</p>}
    </>}
  </details>;
}

function ParkReaderInventory({ locationId, onConfigurePos }) {
  const [tree, setTree] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [readerCheck, setReaderCheck] = useState(null);
  const [checkingPaymentId, setCheckingPaymentId] = useState(null);
  const [paymentChecks, setPaymentChecks] = useState({});
  const [gatewayNotice, setGatewayNotice] = useState("");
  const checkVersion = useRef(0);
  const generation = useRef(0);
  const editorRef = useRef(null);
  const busyRef = useRef(false);
  busyRef.current = busy;
  useEffect(() => {
    if (!editing) return;
    const previous = document.activeElement;
    const dialog = editorRef.current;
    dialog?.querySelector("input")?.focus();
    const handleKey = event => {
      if (event.key === "Escape" && !busyRef.current) setEditing(null);
      if (event.key !== "Tab") return;
      const fields = [...dialog.querySelectorAll("button:not(:disabled), input:not(:disabled)")];
      if (!fields.length) { event.preventDefault(); return; }
      const first = fields[0], last = fields.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    dialog?.addEventListener("keydown", handleKey);
    return () => { dialog?.removeEventListener("keydown", handleKey); previous?.focus(); };
  }, [editing]);
  const load = useCallback(async () => {
    const version = ++generation.current;
    setLoading(true);
    try {
      const data = await api.getPosTree(locationId);
      if (version === generation.current) { setTree(data); setError(""); }
    } catch (err) { if (version === generation.current) setError(err.message || "Could not load readers."); }
    finally { if (version === generation.current) setLoading(false); }
  }, [locationId]);
  useEffect(() => {
    const currentGeneration = generation;
    setTree(null); setEditing(null); setDraft(emptyDraft);
    load();
    return () => { currentGeneration.current++; };
  }, [load]);
  async function run(action) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true); setError("");
    try { await action(); await load(); return true; }
    catch (err) { setError(err.message || "Could not save terminal settings."); return false; }
    finally { busyRef.current = false; setBusy(false); }
  }
  const readers = tree?.readers || [];
  const nuvei = tree?.enrollment === "tid-per-till";
  const localBridge = tree?.adapterKey === "nuvei.terminal";
  const canCheck = tree?.adapterKey === "nuvei.terminalCloud";
  const supported = ["tid-per-till", "cloud-readers"].includes(tree?.enrollment);
  const gateway = tree?.terminalGateway;
  const legacyTree = tree && !Array.isArray(tree.readers);
  const identity = reader => [reader.model, reader.serialNumber || reader.providerTerminalId].filter(Boolean).join(" / ");
  const openEditor = reader => {
    checkVersion.current++;
    setReaderCheck(null); setError("");
    setEditing(reader || "new");
    setDraft(reader ? { ...emptyDraft, label: reader.displayName || "", model: reader.model || "", serialNumber: reader.serialNumber || "",
      providerTerminalId: reader.providerTerminalId || "", registerId: reader.registerId || "", bridgeEndpoint: reader.bridgeEndpoint || "",
      terminalMid: reader.terminalRouting?.terminalMid || "", terminalCloudUrl: reader.terminalRouting?.terminalCloudUrl || "" } : emptyDraft);
  };
  const set = (key, value) => {
    checkVersion.current++;
    setReaderCheck(null);
    setDraft(current => ({ ...current, [key]: value }));
  };
  function readerBody() {
    const body = { label: draft.label.trim(), model: draft.model.trim(), serialNumber: draft.serialNumber.trim() };
    if (nuvei) {
      body.providerTerminalId = draft.providerTerminalId.trim();
      if (localBridge) Object.assign(body, { bridgeEndpoint: draft.bridgeEndpoint.trim(), bridgeAuthToken: draft.bridgeAuthToken.trim() || undefined });
      else Object.assign(body, { registerId: draft.registerId.trim(), registerAuthKey: draft.registerAuthKey.trim() || undefined },
        readerRoutingPatch(gateway?.mode, draft.terminalMid, draft.terminalCloudUrl, editing?.terminalRouting));
    }
    else if (editing === "new") body.registrationCode = draft.registrationCode.trim();
    return body;
  }
  async function checkCredentials() {
    if (busyRef.current || !editorRef.current?.reportValidity()) return;
    const version = ++checkVersion.current;
    busyRef.current = true; setBusy(true); setError(""); setReaderCheck(null);
    try {
      const result = await api.testReaderConnection({ locationId, ...readerBody(), ...(editing === "new" ? {} : { terminalId: editing.terminalId }) });
      if (version === checkVersion.current) setReaderCheck(result);
    } catch (err) {
      if (version === checkVersion.current) setError(err.message || "Could not check reader credentials.");
    } finally { busyRef.current = false; setBusy(false); }
  }
  async function saveReader(event) {
    event.preventDefault();
    if (canCheck && !readerCheck?.ok) return;
    const body = readerBody();
    if (!body.serialNumber) return;
    const saved = await run(() => editing === "new"
      ? api.addReader({ locationId, ...body })
      : api.updateReader(editing.terminalId, { locationId, ...body, displayName: body.label }));
    if (saved) { setEditing(null); setDraft(emptyDraft); }
  }
  async function checkPendingPayment(payment) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setCheckingPaymentId(payment.transactionId);
    try {
      const result = await api.checkReaderPayment({ locationId, transactionId: payment.transactionId });
      await load();
      setPaymentChecks(current => ({ ...current, [payment.transactionId]: {
        message: result.message || (result.reviewRequired ? "The payment outcome needs review with Nuvei." :
          ["pending", "processing", "authorized"].includes(result.status) ? "Payment remains unresolved. Reader settings remain locked." : `Payment status: ${result.status}.`),
        reason: result.reason,
        checkedAt: result.checkedAt || new Date().toISOString(),
      } }));
    } catch (err) {
      setPaymentChecks(current => ({ ...current, [payment.transactionId]: { message: err.message || "Payment status could not be checked.", checkedAt: new Date().toISOString() } }));
    } finally { busyRef.current = false; setBusy(false); setCheckingPaymentId(null); }
  }
  return <section className="control-reader-inventory">
    {gateway && <TerminalCloudSettings
      key={`${locationId}:${gateway.mode}:${gateway.configuredAtPark}:${gateway.terminalMid}:${gateway.terminalCloudUrl}`}
      gateway={gateway} disabled={busy || loading}
      onSave={async terminalSettings => {
        checkVersion.current++;
        setReaderCheck(null);
        setGatewayNotice("");
        const saved = await run(() => api.updateParkTerminalCloud(locationId, terminalSettings));
        if (saved) setGatewayNotice("Park default saved.");
        return saved;
      }} />}
    {gatewayNotice && <p role="status">{gatewayNotice}</p>}
    {legacyTree ? <LegacyPosCardTree locationId={locationId} tree={tree} busy={busy || loading} error={error} run={run} /> : <>
    <header className="control-reader-header">
      <div><h3>Park card readers</h3><span>{readers.length} registered · {readers.filter(reader => reader.posDeviceId != null).length} assigned {tree?.mode ? `· ${tree.mode}` : ""}</span></div>
      <div className="control-reader-actions">
        <Button variant="ghost" size="sm" aria-label="Refresh readers" title="Refresh readers" disabled={busy || loading} onClick={load}><FiRefreshCw /></Button>
        <Button size="sm" disabled={busy || loading || !tree?.routed || !supported} onClick={() => openEditor(null)}><FiPlus /> Add card reader</Button>
      </div>
    </header>
    {error && <p role="alert" className="control-reader-error">{error}</p>}
    {loading && <p role="status">Loading reader inventory...</p>}
    {canCheck && <p className="control-reader-connectivity-note">
      Physical device connectivity is not available from the Nuvei register check. A successful check confirms cloud session access only.
      {" "}<a href="https://docs.nuvei.com/documentation/control-panel-docs/operations/terminal-management/" target="_blank" rel="noreferrer">View Nuvei instructions</a>
      {" "}to check each terminal's Cloud Service Connectivity Status and Last Heartbeat.
    </p>}
    {!loading && !tree?.routed && <div className="control-reader-empty">POS payment route not configured.
      {onConfigurePos && <Button size="sm" onClick={onConfigurePos}>Configure POS route</Button>}
    </div>}
    <div className="control-reader-list">
      {readers.map(reader => <div className="control-reader-row" key={reader.terminalId}>
        <FiCreditCard aria-hidden="true" />
        <div className="control-reader-description"><strong>{reader.displayName}</strong><span>{identity(reader)}</span>
          <span>{reader.providerMode || "Environment needs review"} · {reader.busy ? "Busy - unresolved payment" : reader.availabilityLabel}</span>
          <span><Badge tone="neutral">Device connectivity: unknown</Badge></span>
          {reader.busy && <div className="control-reader-pending">
            <p>Resolve the pending payment before changing the reader assignment in Admin.</p>
            {(reader.pendingPayments || []).map(payment => <div key={payment.transactionId} className="control-reader-pending-attempt">
              <span>Payment #{payment.transactionId} · {payment.currency} {Number(payment.amount).toFixed(2)} · {payment.status}</span>
              <Button variant="outline" size="sm" disabled={busy || loading} aria-label={`Check pending payment ${payment.transactionId}`}
                onClick={() => checkPendingPayment(payment)}>{checkingPaymentId === payment.transactionId ? "Checking payment..." : "Check pending payment"}</Button>
              {paymentChecks[payment.transactionId] && <div role="status" className="control-reader-check-result">
                <span>{paymentChecks[payment.transactionId].message}</span>
                {paymentChecks[payment.transactionId].reason && <span>Payment status code: <code>{paymentChecks[payment.transactionId].reason}</code></span>}
                <span>Checked: <time dateTime={paymentChecks[payment.transactionId].checkedAt}>{new Date(paymentChecks[payment.transactionId].checkedAt).toLocaleString()}</time></span>
              </div>}
            </div>)}
            {!reader.pendingPayments?.length && <span>Refresh readers to load the pending payment. If it is still unavailable, ask an administrator to review the reader reservation.</span>}
          </div>}
          {reader.requiresAssignmentReview && <span className="control-reader-error">Assignment needs review{reader.assignmentReviewReasons?.some(reason => ["duplicate_physical_reader", "duplicate_reader_identity"].includes(reason)) ? ": duplicate terminal registration" : ""}.</span>}
          <details className="control-reader-details">
            <summary>Reader details</summary>
            <dl>
              <dt>Reader name</dt><dd>{reader.displayName}</dd>
              <dt>Model</dt><dd>{reader.model || "Not set"}</dd>
              <dt>Sl. no.</dt><dd>{reader.serialNumber || "Not set"}</dd>
              <dt>Terminal ID</dt><dd>{reader.providerTerminalId || "Not set"}</dd>
              <dt>Register ID</dt><dd>{reader.registerId || "Not set"}</dd>
              <dt>Register Auth Key</dt><dd>{reader.hasRegisterAuthKey ? "Saved securely" : "Not set"}</dd>
              {reader.bridgeEndpoint && <><dt>Bridge endpoint</dt><dd>{reader.bridgeEndpoint}</dd><dt>Bridge token</dt><dd>{reader.hasBridgeAuthToken ? "Saved securely" : "Not set"}</dd></>}
            </dl>
          </details>
        </div>
        <Badge tone={reader.posDeviceId == null ? "neutral" : "blue"}>{reader.posDeviceId == null ? "Unassigned" : "Assigned"}</Badge>
        <div className="control-reader-actions">
          <Button variant="outline" size="sm" aria-label={`Edit reader ${reader.displayName}`}
            disabled={busy || loading || reader.busy || (tree.providerId != null && Number(reader.providerId) !== Number(tree.providerId))}
            onClick={() => openEditor(reader)}><FiEdit2 aria-hidden="true" /> Edit</Button>
          <Button variant="outline" size="sm" disabled={busy || loading || reader.busy}
            onClick={async () => {
              const isActive = reader.isActive === false;
              if (isActive || await appConfirm({ title: "Deactivate card reader?", message: `${reader.displayName} will stop accepting new payments.`, confirmLabel: "Deactivate reader" })) {
                await run(() => api.updateReader(reader.terminalId, { locationId, isActive }));
              }
            }}>{reader.isActive === false ? "Activate" : "Deactivate"}</Button>
          <Button variant="ghost" size="sm" title={reader.busy ? "Resolve the pending payment before removing" : reader.posDeviceId != null ? "Clear this reader's POS assignment in Admin before removing it" : "Remove reader"}
            aria-label={`Remove reader ${reader.displayName}`} disabled={busy || loading || reader.busy || reader.posDeviceId != null}
            onClick={async () => {
              if (await appConfirm({ title: `Remove reader "${reader.displayName}"?`, message: "This reader will no longer be available for payments.", confirmLabel: "Remove" })) {
                await run(() => api.removeReaderRow(reader.terminalId, locationId));
              }
            }}><FiTrash2 aria-hidden="true" /></Button>
        </div>
      </div>)}
      {!loading && tree?.routed && !readers.length && <p className="control-reader-empty">No registered card readers.</p>}
    </div>
    {editing && createPortal(<div className="control-reader-backdrop" onClick={event => { if (event.target === event.currentTarget && !busy) setEditing(null); }}>
      <form ref={editorRef} role="dialog" aria-modal="true" aria-label={editing === "new" ? "Add card reader" : "Edit card reader"} className="control-reader-editor" onSubmit={saveReader}>
        <header className="control-reader-header"><h3>{editing === "new" ? "Add card reader" : "Edit card reader"}</h3>
          <Button type="button" variant="ghost" aria-label="Close reader settings" disabled={busy} onClick={() => setEditing(null)}><FiX /></Button>
        </header>
        <span>{tree?.provider} · {editing === "new" ? tree?.mode : editing.providerMode || "Environment needs review"}</span>
        {canCheck && gateway && <dl className="control-reader-gateway-summary">
          <dt>Park default</dt><dd>{gateway.mode}</dd>
          <dt>In-person MID</dt><dd>{gateway.terminalMid || "Not configured explicitly"}</dd>
          <dt>Cloud URL</dt><dd>{gateway.terminalCloudUrl || "Not configured"}</dd>
        </dl>}
        <fieldset disabled={busy} className="control-reader-form-fields">
        <label>Reader name<Input required maxLength={120} value={draft.label} onChange={event => set("label", event.target.value)} /></label>
        <div className="control-reader-fields"><label>Model<Input maxLength={120} placeholder="e.g. Verifone T650c" value={draft.model} onChange={event => set("model", event.target.value)} /></label>
          <label>Serial number<Input required maxLength={120} placeholder="Serial on the device label" value={draft.serialNumber} onChange={event => set("serialNumber", event.target.value)} /></label></div>
        {nuvei ? <>
          <label>Terminal ID<Input required maxLength={120} value={draft.providerTerminalId} onChange={event => set("providerTerminalId", event.target.value)} /></label>
          {localBridge ? <>
            <label>Bridge endpoint<Input required type="url" value={draft.bridgeEndpoint} onChange={event => set("bridgeEndpoint", event.target.value)} /></label>
            <label>New bridge token (optional)<Input type="password" autoComplete="new-password" value={draft.bridgeAuthToken} onChange={event => set("bridgeAuthToken", event.target.value)} /></label>
          </> : <>
          {gateway && <ReaderTerminalRouting mid={draft.terminalMid} url={draft.terminalCloudUrl}
            onMid={value => set("terminalMid", value)} onUrl={value => set("terminalCloudUrl", value)} />}
          <label>Register ID<Input required maxLength={120} value={draft.registerId} onChange={event => set("registerId", event.target.value)} /></label>
          <label>{editing === "new" ? "Register Auth Key" : "New Register Auth Key (optional)"}<Input type="password" autoComplete="new-password" required={editing === "new"} value={draft.registerAuthKey}
            pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}" onChange={event => set("registerAuthKey", event.target.value)} /></label>
          </>}
        </> : editing === "new" ? <label>Stripe registration code<Input required value={draft.registrationCode} onChange={event => set("registrationCode", event.target.value)} /></label> : null}
        </fieldset>
        {canCheck && <div className="control-reader-check">
          {editing !== "new" && <span>Register Auth Key: {editing.hasRegisterAuthKey ? "saved securely; blank keeps the saved key" : "not set"}.</span>}
          <Button type="button" variant="outline" disabled={busy} onClick={checkCredentials}><FiRefreshCw />{busy ? "Working..." : "Check credentials"}</Button>
          {readerCheck && <p role="status" className={readerCheck.ok ? "control-reader-check-accepted" : "control-reader-error"}>{readerCheck.message}</p>}
        </div>}
        {error && <p role="alert" className="control-reader-error">{error}</p>}
        <footer className="control-reader-actions"><Button type="button" variant="outline" disabled={busy} onClick={() => setEditing(null)}>Cancel</Button>
          <Button type="submit" disabled={busy || (canCheck && !readerCheck?.ok)}>Save reader</Button></footer>
      </form>
    </div>, document.body)}
    </>}
  </section>;
}
