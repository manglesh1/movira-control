import test from "node:test";
import assert from "node:assert/strict";
import { comparePeriod } from "./periodComparison.js";

function record() {
  const snapshot = { mode: "shadow", version: 1, organizationId: "34", month: "2026-11",
    attempts: 2, tokens: 100, breakdown: [{ locationId: "34", usage: { attempts: 2, tokens: 100,
      rows: [{ provider: "local", model: "sample", attempts: 2, total_tokens: 100 }] } }] };
  return { snapshot, live: structuredClone(snapshot), check: "matched", closed_at: "2026-12-02" };
}

test("closed comparison rejects scope, version and month mismatches and open previews", () => {
  for (const change of [{ organizationId: "245" }, { version: 2 }, { month: "2026-12" }, { mode: "live" }]) {
    const item = record();
    Object.assign(item.live, change);
    assert.equal(comparePeriod(item), null);
  }
  assert.equal(comparePeriod({ ...record(), closed_at: null }), null);
});

test("late usage is compared at each level without modifying the snapshot", () => {
  const item = record();
  assert.equal(comparePeriod(item).rows.length, 1);
  item.check = "changed";
  item.live.tokens += 20;
  item.live.breakdown[0].usage.tokens += 20;
  item.live.breakdown[0].usage.rows[0].total_tokens += 20;
  assert.deepEqual(comparePeriod(item).rows.map(r => r.delta), [[0, 20], [0, 20], [0, 20]]);
  assert.deepEqual(item.snapshot, record().snapshot);
});

test("missing ledgers and replaced provider rows have unknown deltas", () => {
  const item = record();
  item.check = "changed";
  item.live.breakdown[0].usage.rows[0].provider = "other";
  assert.deepEqual(comparePeriod(item).rows.slice(1).map(r => r.delta), [[null, null], [null, null]]);
  item.check = "unavailable";
  item.live.attempts = item.live.tokens = item.live.breakdown[0].usage = null;
  assert.ok(comparePeriod(item).rows.every(r => r.delta.every(n => n === null)));
});
