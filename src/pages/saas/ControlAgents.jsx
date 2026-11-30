import { useState } from "react";
import { toast } from "sonner";
import PageLayout from "../../layouts/PageLayout";
import {
  useGetCalendarAgentLocationsQuery,
  useGetSaasParksQuery,
  useSaveCalendarAgentLocationMutation,
} from "../../features/saas/moviraControlApi";

export default function ControlAgents() {
  const [page, setPage] = useState(1);
  const [locationId, setLocationId] = useState("");
  const parks = useGetSaasParksQuery({ page, limit: 25 });
  const locations = useGetCalendarAgentLocationsQuery();
  const [saveLocation, saveState] = useSaveCalendarAgentLocationMutation();
  const agentLocations = locations.data || [];
  const configured = agentLocations.find((location) => location.venue_id && String(location.venue_id) === locationId);
  const loading = parks.isFetching || locations.isFetching;
  const error = parks.error || locations.error;
  const selectClass = "mt-1 block w-full rounded-lg border border-(--stroke-soft) bg-(--surface-input) p-2.5";

  async function save(event) {
    event.preventDefault();
    try {
      await saveLocation({ locationId }).unwrap();
      toast.success("Location enabled.");
    } catch (failure) {
      toast.error(failure.data?.message || "Could not enable this location.");
    }
  }

  return (
    <PageLayout heading="Agents" breadcrumb={[{ label: "Movira Control", link: "/movira-control/parks" }, { label: "Agents" }]}>
      <section className="max-w-3xl space-y-4 rounded-xl border border-(--stroke-soft) bg-(--surface-card) p-5">
        <h2 className="text-xl font-bold">Location</h2>
        {error && (
          <div className="flex flex-wrap items-center gap-3" role="alert">
            <span>{error.data?.message || "Could not load locations."}</span>
            <button type="button" className="a-btn a-btn--ghost" onClick={() => { parks.refetch(); locations.refetch(); }}>Retry</button>
          </div>
        )}
        <form className="space-y-4" onSubmit={save}>
          <label className="block">Choose a location
            <select className={selectClass} value={locationId} onChange={(event) => setLocationId(event.target.value)} required>
              <option value="">{loading ? "Loading locations…" : "Choose a location"}</option>
              {(parks.currentData?.parks || []).map((park) => (
                <option key={park.locationId} value={park.locationId}>{park.name} (#{park.locationId})</option>
              ))}
            </select>
          </label>
          {(page > 1 || parks.currentData?.pagination?.totalPages > 1) && (
            <div className="flex items-center gap-3">
              <button className="a-btn a-btn--ghost" type="button" disabled={loading || page <= 1} onClick={() => { setLocationId(""); setPage(page - 1); }}>Previous</button>
              <span>Page {page}</span>
              <button className="a-btn a-btn--ghost" type="button" disabled={loading || page >= (parks.currentData?.pagination?.totalPages || 1)} onClick={() => { setLocationId(""); setPage(page + 1); }}>Next</button>
            </div>
          )}
          {configured
            ? <p role="status">Enabled. Use this location in Calendar Sources and Marketing Calendar.</p>
            : <button className="a-btn a-btn--primary" type="submit" disabled={!locationId || loading || Boolean(error) || saveState.isLoading}>
              {saveState.isLoading ? "Enabling…" : "Enable location"}
            </button>}
        </form>
        <div className="space-y-2 border-t border-(--stroke-soft) pt-4">
          <h3 className="font-semibold">Configured locations</h3>
          {agentLocations.some((location) => location.venue_id) ? (
            <ul className="space-y-1">
              {agentLocations.filter((location) => location.venue_id).map((location) => (
                <li key={location.id}>{location.name} · Movira ID {location.venue_id}</li>
              ))}
            </ul>
          ) : !loading && !error && <p>No locations configured yet.</p>}
        </div>
      </section>
    </PageLayout>
  );
}
