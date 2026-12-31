import test from "node:test";
import assert from "node:assert/strict";
import { routeSummary, summarizePeriod } from "./dashboardData.js";

test("counts recorded attempts separately and keeps incomplete counters unknown", () => {
  const rows = [{ total_tokens: null, unknown: 4, fallbacks: 0 }, { total_tokens: 25, fallbacks: 1 },
    { total_tokens: 75, fallbacks: 0 }];
  const result = summarizePeriod({ tokens: 100, rows });
  assert.equal(result.fallbacks, 1);
  assert.deepEqual(result.segments.map(s => [s.start, s.share]), [[0, 75], [75, 25], [100, 0]]);
  assert.equal(result.segments[2].total_tokens, null);
  assert.equal(rows[0].total_tokens, null);
});

test("missing statements differ from a measured zero month", () => {
  assert.equal(summarizePeriod(null), null);
  assert.equal(summarizePeriod({ tokens: 0, rows: [{ total_tokens: 0, fallbacks: 0 }] }).segments[0].share, 0);
});

test("inheritance alone does not count as a configured model", () => {
  const agents = [{ id: "staff" }, { id: "guest" }, { id: "calendar" }];
  const routes = routeSummary(agents, { agents: {
    staff: { inherit: true, primary: null }, guest: { inherit: false, primary: { model: "custom" } },
    calendar: { inherit: true, primary: { model: "default" } },
  } });
  assert.equal(routes.custom, 1);
  assert.equal(routes.configured, 2);
  assert.equal(routeSummary(agents, null).configured, null);
});
