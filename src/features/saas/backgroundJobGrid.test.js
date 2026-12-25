import test from "node:test";
import assert from "node:assert/strict";
import { dateTime, frequencyLabel, historyPagination, jobStatus } from "./backgroundJobGrid.js";

test("current worker state takes precedence over the last run", () => {
  const job = { available: true, enabled: true, status: "succeeded" };
  assert.equal(jobStatus(job), "succeeded");
  assert.equal(jobStatus({ ...job, queued: true }), "queued");
  assert.equal(jobStatus({ ...job, enabled: false }), "disabled");
  assert.equal(jobStatus({ ...job, available: false }), "unavailable");
  assert.equal(jobStatus({ ...job, running: true, enabled: false }), "running");
});

test("frequency labels distinguish seconds, minutes and custom schedules", () => {
  assert.equal(frequencyLabel("*/5 * * * * *"), "Every 5 seconds");
  assert.equal(frequencyLabel("* * * * *"), "Every minute");
  assert.equal(frequencyLabel("10 3 * * 1"), "10 3 * * 1");
});

test("date filters use the local day even near midnight", () => {
  const value = new Date(2026, 11, 25, 0, 2).toISOString();
  assert.match(dateTime(value), /^2026-12-25 /);
  assert.equal(dateTime(null), "");
  assert.equal(dateTime("invalid"), "");
});

test("history paging uses the last unfiltered run ID and can return to newest", () => {
  const rows = Array.from({ length: 50 }, (_, index) => ({ id: 1000 - index * 2 }));
  let cursors = [null];
  const set = next => { cursors = next; };
  const first = historyPagination(cursors, rows, false, set);
  assert.equal(first.totalIsExact, false);
  first.onPageChange(4);
  assert.deepEqual(cursors, [null]);
  first.onPageChange(2);
  assert.deepEqual(cursors, [null, 902]);
  const last = historyPagination(cursors, [{ id: 890 }], false, set);
  assert.equal(last.total, 51);
  assert.equal(last.hasMore, false);
  last.onPageChange(3);
  assert.deepEqual(cursors, [null, 902]);
  last.onPageChange(1);
  assert.deepEqual(cursors, [null]);
});
