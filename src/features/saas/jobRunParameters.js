// A background job run for chosen dates and/or one location. The backend
// checks everything again, including future dates in each park's time zone
// (aeroSportsAdmin docs/ref-jobs.md).
const DAY_MS = 86400000;

/** Request body from the form: only what was filled in. */
export function runBody({ from, to, locationId, batchSize, basis, dryRun }) {
  const body = {};
  if (from) body.from = from;
  if (from && to) body.to = to;
  if (locationId) body.locationId = Number(locationId);
  if (batchSize !== undefined) body.batchSize = Number(batchSize);
  if (basis !== undefined) body.basis = basis;
  if (dryRun !== undefined) body.dryRun = dryRun;
  return body;
}

/** Why the form cannot be sent yet, or null. */
export function runProblem({ from, to, locationId, batchSize, basis, dryRun }, ledger = false) {
  if (ledger && basis !== undefined && !["both", "cash", "accrual"].includes(basis)) return "Choose an accounting basis.";
  if (ledger && dryRun !== undefined && typeof dryRun !== "boolean") return "Choose a run mode.";
  if (ledger && batchSize !== undefined && (!/^[1-9]\d{0,2}$/.test(String(batchSize)) || Number(batchSize) > 500))
    return "Enter a batch size from 1 to 500 bookings.";
  if (ledger && !locationId) return "Choose a location.";
  if (ledger && (!from || !to)) return "Choose both ledger dates.";
  if (to && !from) return "Choose a start date.";
  if (from && to && to < from) return "The end date must be on or after the start date.";
  if (locationId && !/^[1-9]\d{0,8}$/.test(String(locationId))) return "Enter the location’s number.";
  if (!from && !locationId) return "Choose dates, a location, or both.";
  return null;
}

/** What a run covers, for the form and the run history. */
export function runCoverage(parameters, locationName = id => "Location " + id) {
  if (!parameters) return "";
  const { from, to, locationId, batchSize, basis, dryRun } = parameters;
  const where = (locationId ? locationName(locationId) : "All locations")
    + (basis ? " · " + ({ both: "Cash then Accrual", cash: "Cash", accrual: "Accrual" })[basis] + (dryRun ? " · Dry run" : " · Post") : "")
    + (batchSize ? " · Batch size " + batchSize : "");
  if (!from) return where + " · Usual nightly dates";
  if (!to) return where + " · " + from + " to today";
  if (from === to) return where + " · " + from;
  const days = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
  return where + " · " + from + " to " + to + " (" + days + " days)";
}
