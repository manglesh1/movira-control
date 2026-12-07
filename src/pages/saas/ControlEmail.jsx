import TransactionalEditorOptions from "../../components/email/TransactionalEditorOptions.jsx";
import TransactionalSectionEditor from "../../components/email/TransactionalSectionEditor.jsx";
import { useCallback, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import { isSuperAdmin } from "../../auth/access";
import AccessDenied from "../AccessDenied";
import {
  useLazyGetControlEmailAttachmentFilesQuery,
  useUploadControlEmailAttachmentFileMutation,
  useGetControlEmailCatalogQuery,
  useGetControlEmailTemplateQuery,
  useGetControlEmailOperationsQuery,
  usePreviewControlEmailTemplateMutation,
  usePublishControlEmailTemplateMutation,
  useRestoreControlEmailTemplateMutation,
} from "../../features/saas/moviraControlApi";

const staffFlows = [
  { event: "employee.password_reset.link_requested", key: "employeePasswordResetLink", label: "Manager password reset", description: "Sends a private reset link. The employee chooses when to change their shared password." },
  { event: "employee.park.invited", key: "employeeParkInvitation", label: "Park invitation", description: "Employee accepts access to an additional park." },
  { event: "employee.portal.created", key: "employeeWelcome", label: "Staff welcome", description: "Sent after employee portal credentials are created." },
  { event: "employee.credentials.regenerated", key: "employeePasswordRegenerated", label: "Regenerated password (legacy)", description: "Sent after a manager issues a new temporary password." },
  { event: "employee.password_reset.otp_requested", key: "employeePasswordRecoveryOtp", label: "Forgot password", description: "Sends the verification code requested from the employee portal." },
];
const panel = "rounded-xl border border-slate-200 bg-[var(--surface-panel)] p-4";
const field = "w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2";
const primary = "rounded-lg bg-[#7220e6] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50";
const secondary = "rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50";
const errorMessage = (error) => {
  const message = error?.data?.message || error?.data?.error;
  if (typeof message === "string" && /<!doctype|<html/i.test(message)) return "The gateway blocked this request. Your session is still active. Saved-template previews remain available; draft HTML requests may need a gateway configuration review.";
  return message || "Request failed.";
};
const displayDate = (value) => value ? new Date(value).toLocaleString() : "—";

export default function ControlEmail() {
  const user = useSelector((state) => state.auth.user);
  const [tab, setTab] = useState("catalog");
  if (!isSuperAdmin(user)) return <AccessDenied />;
  return (
    <main className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold">Email</h1>
        <p className="mt-1 text-sm">Manage Movira defaults and monitor transactional delivery.</p>
      </header>
      <nav aria-label="Email sections" className="flex flex-wrap gap-2">
        <button type="button" className={tab === "catalog" ? primary : secondary} onClick={() => setTab("catalog")}>Template catalog</button>
        <button type="button" className={tab === "operations" ? primary : secondary} onClick={() => setTab("operations")}>Email operations</button>
      </nav>
      {tab === "operations" ? <Operations /> : <Catalog />}
    </main>
  );
}

const staffFlowFor = (row) => staffFlows.find(flow => flow.key === row.key || row.events.some(event => event.type === flow.event));
const categoryFor = (row) => staffFlowFor(row) ? "Staff" : (row.family || "Other").replace(/[_-]/g, " ").replace(/\b\w/g, letter => letter.toUpperCase());

function Catalog() {
  const { data, error, isLoading } = useGetControlEmailCatalogQuery();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All categories");
  const [selectedId, setSelectedId] = useState("");
  const rows = data?.data || [];
  const selected = rows.find((row) => row.id === selectedId);
  const categories = ["Staff", ...[...new Set(rows.map(categoryFor))].filter(value => value !== "Staff").sort()];
  const visible = rows.filter(row => category === "All categories" || categoryFor(row) === category)
    .filter(row => [row.name, row.key, row.locale, categoryFor(row), staffFlowFor(row)?.label, ...row.events.map(event => event.type)]
      .some(value => value?.toLowerCase().includes(search.trim().toLowerCase())));
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(280px,1fr)_minmax(0,2fr)]">
      <section className={panel}>
        <h2 className="mb-3 font-bold">Template catalog</h2>
        <label className="mb-3 grid gap-1 text-sm font-semibold">Category
          <select className={field} value={category} onChange={event => setCategory(event.target.value)}>
            <option>All categories</option>{categories.map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        <input className={field} aria-label="Search master templates" placeholder="Search name, event or language" value={search} onChange={event => setSearch(event.target.value)} />
        {category === "Staff" && <p className="mt-3 text-sm">Welcome, regenerated-password and forgot-password emails. Select a template to view its CRM binding and preview it. Passwords and verification codes remain controlled by the backend.</p>}
        {isLoading && <p className="mt-3" role="status">Loading templates…</p>}
        {error && <p className="mt-3" role="alert">{errorMessage(error)}</p>}
        {!isLoading && !error && visible.length === 0 && <p className="mt-3 text-sm">No templates match these filters.</p>}
        <div className="mt-3 grid max-h-[65vh] gap-2 overflow-auto">
          {visible.map(row => {
            const flow = staffFlowFor(row);
            return <button type="button" aria-pressed={selectedId === row.id} className={`${secondary} grid gap-1 text-left ${selectedId === row.id ? "border-violet-500 bg-violet-50" : ""}`} key={row.id} onClick={() => setSelectedId(row.id)}>
              <span>{flow?.label || row.name} · {row.locale}</span>
              <span className="text-xs font-normal">{categoryFor(row)} · {row.scope === "movira_control" ? "Movira Control" : "Park default"}</span>
              {flow && <span className="text-xs font-normal">{flow.description}</span>}
              <span className={`text-xs font-normal ${row.events.length ? "text-green-700" : "text-amber-700"}`}>{row.events.length ? `${row.events.length} active event binding(s)` : "No active event binding"}{row.scope === "location" ? ` · ${row.customizedLocations} customized` : ""}</span>
            </button>;
          })}
        </div>
      </section>
      {selected ? <MasterTemplate key={selected.id} row={selected} /> : <p className={panel}>Select an email to review its binding, edit its content and preview with sample data. No email is sent by previewing.</p>}
    </div>
  );
}

function MasterTemplate({ row }) {
  const { currentData, error, isFetching } = useGetControlEmailTemplateQuery(row.id);
  if (error) return <p className={panel} role="alert">{errorMessage(error)}</p>;
  if (!currentData) return <p className={panel} role="status">Loading master…</p>;
  const template = currentData.data;
  return <MasterEditor key={`${row.id}:${template.updatedAt}`} row={row} template={template} refreshing={isFetching} />;
}

function MasterEditor({ row, template, refreshing }) {
  const [listFiles] = useLazyGetControlEmailAttachmentFilesQuery();
  const [uploadFile] = useUploadControlEmailAttachmentFileMutation();
  const loadEmailFiles = useCallback(async () => (await listFiles(undefined, false).unwrap()).data, [listFiles]);
  const uploadEmailFile = useCallback(async file => (await uploadFile({file}).unwrap()).data, [uploadFile]);
  const [subject, setSubject] = useState(template.subject || "");
  const [content, setContent] = useState(template.editorType === "design" ? JSON.stringify(template.designJson, null, 2) : template.body);
  const [plainText, setPlainText] = useState(template.plainText || "");
  const [eventType, setEventType] = useState(row.events[0]?.type || "");
  const [preview, setPreview] = useState(null);
  const [editorView, setEditorView] = useState("sections");
  const [publish, publishing] = usePublishControlEmailTemplateMutation();
  const [render, rendering] = usePreviewControlEmailTemplateMutation();
  const [restore, restoring] = useRestoreControlEmailTemplateMutation();

  function payload() {
    return {
      id: row.id, subject, plainText, expectedUpdatedAt: template.updatedAt,
      ...(template.editorType === "design" ? { designJson: JSON.parse(content) } : { body: content }),
    };
  }

  async function showPreview() {
    try {
      const unchanged = subject === (template.subject || "")
        && plainText === (template.plainText || "")
        && content === (template.editorType === "design" ? JSON.stringify(template.designJson, null, 2) : template.body);
      // Render the saved master on the server instead of retransmitting its HTML.
      const response = await render(unchanged ? { id: row.id, eventType } : { ...payload(), eventType }).unwrap();
      setPreview(response.data);
    } catch (error) {
      toast.error(error instanceof SyntaxError ? "The template JSON is invalid." : errorMessage(error));
    }
  }

  async function publishMaster(event) {
    event.preventDefault();
    if (!window.confirm("Publish this master for locations using the Movira default?")) return;
    try {
      await publish(payload()).unwrap();
      toast.success("Master template published.");
    } catch (error) {
      toast.error(error instanceof SyntaxError ? "The template JSON is invalid." : errorMessage(error));
    }
  }

  async function restoreMaster(revisionId) {
    if (!window.confirm("Restore this revision as the published master?")) return;
    try {
      await restore({ id: row.id, revisionId, expectedUpdatedAt: template.updatedAt }).unwrap();
      toast.success("Master revision restored.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  const parsedDesign = useMemo(() => {
    if (template.editorType !== "design") return null;
    try { return JSON.parse(content); } catch { return null; }
  }, [template.editorType, content]);

  return (
    <section className={`${panel} space-y-4`}>
      <div>
        <div className="flex items-start justify-between gap-3"><h2 className="text-lg font-bold">{row.name} · {row.locale}</h2>{template.editorType === "design" && <TransactionalEditorOptions value={editorView} onChange={setEditorView} advancedLabel="Advanced JSON" status="Master default · location customizations stay unchanged"/>}</div>
        <p className="mt-1 text-sm">Master template · {row.key} · {row.customizedLocations || 0} location customizations</p>
        <p className="mt-1 text-sm">Publishing updates locations using this default. Location-specific overrides keep their own content.</p>
        <details className="mt-3 space-y-2" aria-label="Event bindings"><summary className="cursor-pointer text-sm font-semibold">Event bindings · {row.events.length} active</summary>{row.events.map(event => <div key={event.type} className="rounded-lg border border-slate-200 p-3 text-sm"><strong>{staffFlows.find(flow => flow.event === event.type)?.label || event.description || event.type}</strong><p className="text-green-700">Active CRM binding</p><code className="block break-all text-xs">{event.type} → {event.templateKey || row.key}</code><p className="mt-1">{event.description}</p>{event.requiredVariables?.length > 0 && <p className="mt-2">Backend variables: {event.requiredVariables.map(variable => <code key={variable} className="mr-2 inline-block">{`{{${variable}}}`}</code>)}</p>}</div>)}</details>
      </div>
      <form className="grid gap-3" onSubmit={publishMaster}>
        {(template.editorType !== "design" || editorView !== "sections") && <label className="grid gap-1 text-sm font-semibold">Subject<input className={field} required maxLength={500} value={subject} onChange={(event) => { setSubject(event.target.value); setPreview(null); }} /></label>}

        {template.editorType === "design" && editorView === "sections" ? parsedDesign?.sections?.length ? (
          <div className="txn-control-editor-shell txn-control-workspace">
            <TransactionalSectionEditor
              subject={subject}
              onSubjectChange={value => {setSubject(value);setPreview(null);}}
              onListFiles={loadEmailFiles}
              onUploadFile={uploadEmailFile}
              design={parsedDesign}
              templateKey={row.key}
              context="master"
              sampleKey={JSON.stringify({ subject, plainText, eventType })}
              onChange={(next) => { setContent(JSON.stringify(next, null, 2)); setPreview(null); }}
              onRender={async (nextDesign, { signal } = {}) => {
                const request = render({ ...payload(), designJson: nextDesign, eventType });
                const abort = () => request.abort();
                signal?.addEventListener("abort", abort, { once: true });
                try { return (await request.unwrap()).data; }
                finally { signal?.removeEventListener("abort", abort); }
              }}
            />
          </div>
        ) : <p role="alert">The design JSON is invalid or has no sections. Open Advanced JSON to correct it.</p> : (
          <label className="grid gap-1 text-sm font-semibold">{template.editorType === "design" ? "Design JSON" : "Email HTML"}<textarea className={`${field} font-mono`} required rows={12} value={content} onChange={(event) => { setContent(event.target.value); setPreview(null); }} /></label>
        )}
        <label className="grid gap-1 text-sm font-semibold">Plain text fallback<textarea className={field} rows={3} value={plainText} onChange={(event) => { setPlainText(event.target.value); setPreview(null); }} /></label>
        <div className="flex flex-wrap items-center gap-2">
          {row.events.length > 1 && <select aria-label="Preview event" className={secondary} value={eventType} onChange={(event) => { setEventType(event.target.value); setPreview(null); }}>{row.events.map((event) => <option key={event.type}>{event.type}</option>)}</select>}
          <button type="button" className={secondary} disabled={rendering.isLoading} onClick={showPreview}>Preview with sample data</button>
          <button type="submit" className={primary} disabled={refreshing || publishing.isLoading}>Publish master</button>
        </div>
      </form>
      <p className="text-xs">Preview uses fictional credentials and codes, and never queues an email. Portal URLs in previews are samples; actual links come from the backend environment.</p>
      {preview && <div><p className="mb-2 font-semibold">{preview.subject}</p><iframe title="Email preview" className="h-96 w-full rounded-lg border border-slate-200 bg-white" sandbox="" srcDoc={preview.html} /><details className="mt-2"><summary className="cursor-pointer text-sm font-semibold">Plain text preview</summary><pre className="mt-2 whitespace-pre-wrap break-words text-sm">{preview.text || "No plain text content"}</pre></details></div>}
      <details>
        <summary className="cursor-pointer font-semibold">Published revision history</summary>
        {template.history.length === 0 && <p className="mt-2 text-sm">No revisions recorded yet.</p>}
        {template.history.map((revision) => (
          <div key={revision.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-sm">
            <span>{revision.subject || "No subject"} · {displayDate(revision.createdAt)}</span>
            <button type="button" className={secondary} disabled={restoring.isLoading || refreshing} onClick={() => restoreMaster(revision.id)}>Restore</button>
          </div>
        ))}
      </details>
    </section>
  );
}

function Operations() {
  const { currentData, error, isFetching, refetch } = useGetControlEmailOperationsQuery(undefined, { pollingInterval: 15000 });
  const monitor = currentData?.data;
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm">Last checked {displayDate(monitor?.generatedAt)}</p>
        <button type="button" className={secondary} disabled={isFetching} onClick={refetch}>Refresh</button>
      </div>
      {error && <p className={panel} role="alert">{errorMessage(error)}</p>}
      {!monitor && isFetching && <p role="status">Checking email operations…</p>}
      {monitor && <>
        {(monitor.summary.dlqVisible > 0 || monitor.summary.stuckSending > 0 || monitor.workers.some((worker) => worker.health !== "online")) &&
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950" role="status">
            Delivery needs attention. Review stuck messages, dead-letter queues, and worker health below.
          </p>}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[["Waiting", "waiting"], ["Stuck sending", "stuckSending"], ["Failed", "failed"], ["Dead-letter queue", "dlqVisible"]].map(([label, key]) => (
            <div className={panel} key={key}><div className="text-sm">{label}</div><strong className="text-xl">{monitor.summary[key]}</strong></div>
          ))}
        </div>
        <div className={`${panel} overflow-auto`}>
          <h2 className="mb-3 font-bold">Queues</h2>
          <table className="w-full text-left text-sm">
            <thead><tr><th>Queue</th><th>Status</th><th>Waiting</th><th>In flight</th><th>Delayed</th></tr></thead>
            <tbody>{monitor.queues.map((queue) => <tr className="border-t border-slate-200" key={queue.key}><td className="py-2">{queue.label}</td><td>{!queue.configured ? "Not configured" : queue.ok ? "Reachable" : "Unavailable"}</td><td>{queue.attributes?.visible ?? "—"}</td><td>{queue.attributes?.inFlight ?? "—"}</td><td>{queue.attributes?.delayed ?? "—"}</td></tr>)}</tbody>
          </table>
        </div>
        <div className={`${panel} space-y-2`}>
          <h2 className="font-bold">Workers</h2>
          {!monitor.workers.length && <p className="text-sm">No worker heartbeats recorded.</p>}
          {monitor.workers.map((worker) => <div key={worker.id} className="border-t border-slate-200 pt-2 text-sm"><strong>{worker.workerType} · {worker.health}</strong><p>Last heartbeat {displayDate(worker.lastHeartbeatAt)} · Last processed {displayDate(worker.lastProcessedAt)}</p>{worker.lastError && <p className="text-red-700">{worker.lastError}</p>}</div>)}
        </div>
      </>}
    </section>
  );
}
