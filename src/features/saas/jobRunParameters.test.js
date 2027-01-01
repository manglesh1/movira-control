import test from "node:test";
import assert from "node:assert/strict";
import { runDraft, runBody, runCoverage, runProblem } from "./jobRunParameters.js";

test("only filled-in fields are sent", () => {
  assert.deepEqual(runBody({ from: "2026-01-01", to: "2026-01-31", locationId: "3" }), { from: "2026-01-01", to: "2026-01-31", locationId: 3 });
  assert.deepEqual(runBody({ from: "2026-01-01", to: "", locationId: "" }), { from: "2026-01-01" });
  assert.deepEqual(runBody({ from: "", to: "", locationId: "2" }), { locationId: 2 });
});

test("an incomplete form says what is missing", () => {
  assert.match(runProblem({ from: "", to: "", locationId: "" }), /dates, a location/);
  assert.match(runProblem({ from: "", to: "2026-01-01", locationId: "" }), /start date/);
  assert.match(runProblem({ from: "2026-01-02", to: "2026-01-01", locationId: "" }), /on or after/);
  assert.match(runProblem({ from: "2026-01-02", to: "", locationId: "x" }), /number/);
  assert.equal(runProblem({ from: "2026-01-01", to: "2026-01-01", locationId: "" }), null);
  assert.equal(runProblem({ from: "", to: "", locationId: "2" }), null);
});

test("coverage names the location and counts both end days, also across a clock change", () => {
  const name = id => "Park " + id;
  assert.equal(runCoverage(null), "");
  assert.equal(runCoverage({ from: "2026-03-01", to: "2026-03-31", locationId: 3 }, name), "Park 3 · 2026-03-01 to 2026-03-31 (31 days)");
  assert.equal(runCoverage({ from: "2026-03-01", to: "2026-03-01", locationId: null }), "All locations · 2026-03-01");
  assert.equal(runCoverage({ from: "2026-03-01", to: null, locationId: null }), "All locations · 2026-03-01 to today");
  assert.equal(runCoverage({ from: null, to: null, locationId: 3 }), "Location 3 · Usual nightly dates");
});

test("ledger needs both dates and a supported location", () => {
  const range = { from: "2025-01-01", to: "2025-01-31", locationId: "2" };
  for (const locationId of ["1", "2", "3", "42"]) assert.equal(runProblem({...range, locationId}, true), null);
  for (const change of [{locationId:""}, {locationId:"0"}, {from:""}, {to:""}, {to:"2024-12-31"}])
    assert.ok(runProblem({...range,...change}, true));
});

test("imported ledger batch size is validated, submitted as a number and visible in history", () => {
  const range = { from: "2025-01-01", to: "2025-01-31", locationId: "2" };
  for (const batchSize of ["1", "125", "500"]) {
    const draft = {...range, batchSize};
    assert.equal(runProblem(draft, true), null);
    assert.equal(runBody(draft).batchSize, Number(batchSize));
    assert.ok(runCoverage(runBody(draft)).includes("Batch size " + batchSize));
  }
  for (const batchSize of ["", "0", "-1", "1.5", "501", "1e2"])
    assert.match(runProblem({...range, batchSize}, true), /batch size/);
  assert.equal(Object.hasOwn(runBody(range), "batchSize"), false);
});

test("ledger run preserves basis, preview and booking limit", () => {
  const args = { locationId: "3", from: "2026-11-01", to: "2026-11-30", batchSize: "500", basis: "cash", dryRun: true };
  assert.deepEqual(runBody(args), { ...args, locationId: 3, batchSize: 500 });
  assert.match(runCoverage(args), /Cash · Dry run/);
  assert.ok(runProblem({ ...args, basis: "bad" }, true));
  assert.equal(runProblem(args, true), null);
});

test("Run now sends only the supported parameters for each report job", () => {
  const draft = { from: "2025-01-01", to: "2025-01-31", locationId: "3", basis: "cash", mode: "preview" };
  for (const key of ["area-usage", "attendance-summary", "attendance-check-ins", "funds-received",
    "crm-overview", "crm-overview-repair", "revenue-summary", "ledger-daily", "ledger-sweep"]) {
    const values = runDraft(key, draft, "500", "2");
    assert.equal(runProblem(values, key === "ledger-sweep"), null);
    const body = runBody(values);
    assert.equal(body.locationId, 3);
    assert.equal(body.batchDays, key === "ledger-sweep" ? undefined : 2);
    assert.equal(body.batchSize, key === "ledger-sweep" ? 500 : undefined);
    assert.equal(body.dryRun, key === "ledger-sweep" ? true : undefined);
    assert.equal(body.basis, ["ledger-daily", "revenue-summary", "ledger-sweep"].includes(key) ? "cash" : undefined);
  }
});

test("analytics history and location-only requests reflect actual batches", () => {
  const values = { from: "2025-01-01", batchDays: "1", basis: "cash" };
  assert.match(runCoverage(runBody(values)), /Cash · 1 day per batch/);
  assert.doesNotMatch(runCoverage(runBody(values)), /Post/);
  for (const batchDays of ["", "0", "1.5", "8"]) assert.ok(runProblem({ ...values, batchDays }));
  assert.deepEqual(runBody(runDraft("funds-received", { locationId: "2" }, "500", "7")), { locationId: 2 });
});
