import { useState } from "react";
import { toast } from "sonner";
import { useGetSaasParkEmailLimitsQuery, useUpdateSaasParkEmailLimitsMutation } from "../../features/saas/moviraControlApi";

const FIELDS = [["dailyLimit", "Emails per day"], ["hourlyLimit", "Emails per hour"]];
const button = "min-h-11 rounded-lg px-4 text-sm font-bold disabled:opacity-50";

/** How many emails this park may send. Only Movira Control can change it. */
export default function EmailLimitsSettings({ locationId }) {
  const { data, isLoading, error, refetch } = useGetSaasParkEmailLimitsQuery(locationId);
  const [save, { isLoading: saving }] = useUpdateSaasParkEmailLimitsMutation();
  const [draft, setDraft] = useState(null);
  const limits = data?.limits || null;
  const value = (key) => draft?.[key] ?? String(limits?.[key] ?? "");

  async function submit(body, message) {
    try {
      await save({ locationId, ...body }).unwrap();
      setDraft(null);
      toast.success(message);
    } catch (saveError) {
      toast.error(saveError?.data?.message || "Email limits could not be saved.");
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit(Object.fromEntries(FIELDS.map(([key]) => [key, Number(value(key))])), "Email limits saved.");
      }}
      aria-labelledby="email-limits-heading"
      className="space-y-3 rounded-xl border border-(--stroke-soft) bg-(--surface-panel) p-4"
    >
      <div>
        <h2 id="email-limits-heading" className="text-sm font-bold text-(--text-strong)">Email limits</h2>
        <p className="mt-1 text-sm text-(--text-muted)">
          {limits ? "This location has its own limits." : "This location uses the default, normally 10,000 a day and 2,000 an hour."}
          {" "}A change applies within a minute. New domains and the park&apos;s own email provider follow their own limits.
        </p>
      </div>
      {error ? (
        <p role="alert" className="text-sm">
          {error?.data?.message || "Email limits could not be loaded."}{" "}
          <button type="button" onClick={refetch} className="min-h-11 font-bold underline">Try again</button>
        </p>
      ) : (
        <fieldset disabled={isLoading || saving} className="flex flex-wrap items-end gap-3">
          {FIELDS.map(([key, label]) => (
            <label key={key} className="text-sm font-semibold text-(--text-strong)">
              {label}
              <input
                type="number" min={1} max={key === "hourlyLimit" ? Number(value("dailyLimit")) || undefined : 10000000} step={1} required
                value={value(key)}
                onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
                className="mt-1 block min-h-11 w-36 rounded-lg border border-(--stroke-soft) bg-(--surface-input) px-3"
              />
            </label>
          ))}
          <button type="submit" disabled={!draft} className={`${button} bg-(--brand-primary) text-white`}>{saving ? "Saving…" : "Save"}</button>
          {limits ? (
            <button type="button" onClick={() => submit({ useDefault: true }, "This location uses the default limits now.")}
              className={`${button} border border-(--stroke-soft) text-(--text-strong)`}>Use default</button>
          ) : null}
        </fieldset>
      )}
    </form>
  );
}
