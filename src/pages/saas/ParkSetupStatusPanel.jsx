import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  useGetSaasParkSetupStatusQuery,
  useUnwaiveSaasParkSetupCheckMutation,
  useWaiveSaasParkSetupCheckMutation,
} from "../../features/saas/moviraControlApi";

// Module Setup Status for one location (backend services/setupStatus): the
// customer's checklist, read-only, plus Control-only waivers of required
// checks. A waiver needs a reason and is written to the park audit log.

const STATUS_STYLE = {
  complete: "border-emerald-200 bg-emerald-50 text-emerald-700",
  waived: "border-blue-200 bg-blue-50 text-blue-700",
  skipped: "border-stone-200 bg-stone-50 text-stone-600",
  incomplete: "border-red-200 bg-red-50 text-red-700",
  blocked: "border-amber-200 bg-amber-50 text-amber-700",
  error: "border-amber-200 bg-amber-50 text-amber-700",
};

const STATUS_LABEL = {
  complete: "Complete",
  waived: "Waived",
  skipped: "Skipped",
  incomplete: "Pending",
  blocked: "Blocked",
  error: "Could not check",
};

const buttonBase =
  "inline-flex min-h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1 text-xs font-bold transition disabled:pointer-events-none disabled:opacity-50";
const secondaryButton = `${buttonBase} border border-stone-200 bg-white text-stone-700 hover:bg-stone-50`;
const primaryButton = `${buttonBase} btn-nexus`;

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-CA", { dateStyle: "medium" });
}

function WaiveForm({ check, onCancel, onSubmit, busy }) {
  const [reason, setReason] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  return (
    <form
      className="mt-3 grid gap-2 rounded-lg border border-stone-200 bg-stone-50 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({ reason: reason.trim(), expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59`).toISOString() : null });
      }}
    >
      <label className="text-xs font-bold text-stone-700" htmlFor={`waive-reason-${check.key}`}>
        Reason for waiving “{check.label}”
      </label>
      <textarea
        id={`waive-reason-${check.key}`}
        required
        rows={2}
        maxLength={1000}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        className="rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-sm"
      />
      <label className="text-xs font-bold text-stone-700" htmlFor={`waive-expiry-${check.key}`}>
        Expires on (optional)
      </label>
      <input
        id={`waive-expiry-${check.key}`}
        type="date"
        value={expiresAt}
        min={new Date().toISOString().slice(0, 10)}
        onChange={(event) => setExpiresAt(event.target.value)}
        className="w-48 rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-sm"
      />
      <div className="flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onCancel}>Cancel</button>
        <button type="submit" className={primaryButton} disabled={busy || !reason.trim()}>Waive check</button>
      </div>
    </form>
  );
}

function CheckRow({ check, locationId, waiving, setWaiving }) {
  const [waive, waiveState] = useWaiveSaasParkSetupCheckMutation();
  const [unwaive, unwaiveState] = useUnwaiveSaasParkSetupCheckMutation();
  const busy = waiveState.isLoading || unwaiveState.isLoading;
  const pending = check.status === "incomplete" || check.status === "blocked";

  const submitWaive = async ({ reason, expiresAt }) => {
    try {
      await waive({ locationId, checkKey: check.key, reason, expiresAt }).unwrap();
      toast.success(`Waived “${check.label}”.`);
      setWaiving(null);
    } catch (error) {
      toast.error(error?.data?.message || "The check could not be waived.");
    }
  };
  const removeWaiver = async () => {
    try {
      await unwaive({ locationId, checkKey: check.key }).unwrap();
      toast.success(`Waiver removed for “${check.label}”.`);
    } catch (error) {
      toast.error(error?.data?.message || "The waiver could not be removed.");
    }
  };

  return (
    <li className="border-t border-stone-100 px-4 py-3 first:border-t-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-bold text-stone-900">{check.label}</p>
            <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${STATUS_STYLE[check.status] || STATUS_STYLE.skipped}`}>
              {STATUS_LABEL[check.status] || check.status}
            </span>
            {check.severity === "recommended" ? (
              <span className="rounded-full border border-stone-200 px-2 py-0.5 text-[11px] font-bold text-stone-500">Recommended</span>
            ) : null}
            {check.regressed ? (
              <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700">
                No longer complete{check.regressedAt ? ` since ${formatDate(check.regressedAt)}` : ""}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs font-semibold text-stone-500">{check.description}</p>
          {check.progress ? (
            <p className="mt-1 text-xs font-semibold text-stone-600">{check.progress.current} of {check.progress.target} done</p>
          ) : null}
          {check.status === "error" && check.error ? (
            <p className="mt-1 text-xs font-semibold text-amber-700">Error: {check.error}</p>
          ) : null}
          {check.waiver ? (
            <p className="mt-1 text-xs font-semibold text-blue-700">
              Waived {formatDate(check.waiver.waivedAt)}: {check.waiver.reason}
              {check.waiver.expiresAt ? ` (until ${formatDate(check.waiver.expiresAt)})` : ""}
            </p>
          ) : null}
          {check.gates?.length && check.severity === "required" ? (
            <p className="mt-1 text-[11px] font-semibold text-stone-400">Gates: {check.gates.join(", ")}</p>
          ) : null}
        </div>
        {check.severity === "required" || (pending && check.managedBy === "control") ? (
          <div className="flex shrink-0 gap-2">
            {/* Checks Movira manages are set up here in Control. */}
            {pending && check.managedBy === "control" && check.link ? (
              <Link className={secondaryButton} to={check.link}>Set up</Link>
            ) : null}
            {check.severity !== "required" ? null : check.status === "waived" ? (
              <button type="button" className={secondaryButton} disabled={busy} onClick={removeWaiver}>Remove waiver</button>
            ) : pending || check.status === "error" ? (
              <button type="button" className={secondaryButton} disabled={busy} onClick={() => setWaiving(check.key)}>Waive</button>
            ) : null}
          </div>
        ) : null}
      </div>
      {waiving === check.key ? (
        <WaiveForm check={check} busy={busy} onCancel={() => setWaiving(null)} onSubmit={submitWaive} />
      ) : null}
    </li>
  );
}

export default function ParkSetupStatusPanel({ park }) {
  const locationId = park?.locationId;
  const [fresh, setFresh] = useState(false);
  const [waiving, setWaiving] = useState(null);
  const { data: view, isLoading, isFetching, isError, refetch } = useGetSaasParkSetupStatusQuery(
    { locationId, fresh },
    { skip: !locationId }
  );

  if (isLoading) return <p className="p-4 text-sm font-semibold text-stone-500">Loading setup status…</p>;
  if (isError || !view) return <p className="p-4 text-sm font-semibold text-red-700">Setup status could not be loaded.</p>;

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
        <div>
          <h2 className="text-lg font-black text-stone-950">Setup status</h2>
          <p className="text-sm font-semibold text-stone-500">
            What this location must set up before each module works. Required checks block their actions until they are complete or waived.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-2xl font-black text-violet-700">{view.percent}%</p>
            <p className="text-xs font-bold text-stone-500">
              {view.requiredPending ? `${view.requiredPending} required pending` : "Required setup complete"}
            </p>
          </div>
          <button
            type="button"
            className={secondaryButton}
            disabled={isFetching}
            onClick={() => (fresh ? refetch() : setFresh(true))}
          >
            Check again
          </button>
        </div>
      </div>

      {view.regressed?.length ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-700">
          {view.regressed.length} check(s) were complete and are now missing. Live sales keep running; new gated actions are blocked.
        </div>
      ) : null}

      {view.modules.length ? (
        view.modules.map((moduleItem) => (
          <div key={moduleItem.key} className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
            <div className="flex items-center justify-between bg-stone-50 px-4 py-2.5">
              <h3 className="text-sm font-black text-stone-900">{moduleItem.label}</h3>
              <span className={`text-xs font-bold ${moduleItem.requiredPending ? "text-red-700" : "text-emerald-700"}`}>
                {moduleItem.done}/{moduleItem.total} done
              </span>
            </div>
            <ul>
              {moduleItem.checks.map((check) => (
                <CheckRow key={check.key} check={check} locationId={locationId} waiving={waiving} setWaiving={setWaiving} />
              ))}
            </ul>
          </div>
        ))
      ) : (
        <p className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-sm font-semibold text-stone-500">
          This location has no modules with setup checks.
        </p>
      )}
      <p className="text-xs font-semibold text-stone-400">Last checked {formatDate(view.evaluatedAt)}.</p>
    </section>
  );
}
