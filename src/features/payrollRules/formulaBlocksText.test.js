import test from "node:test";
import assert from "node:assert/strict";
import { PRESETS } from "./payFormula.js";
import { toText, toTokens } from "./formulaBlocksText.js";

test("every template formula survives text -> blocks -> text unchanged", () => {
  for (const preset of PRESETS) for (const line of [...preset.lines, ...(preset.extraLines || [])]) {
    assert.equal(toText(toTokens(line.expression)), line.expression, line.expression);
  }
});

test("blocks are spaced the way formulas are written", () => {
  assert.equal(toText(toTokens("max(week_hours-44,0)")), "max(week_hours - 44, 0)");
  assert.equal(toText(toTokens("week_hours>44?1.5:(-1)")), "week_hours > 44 ? 1.5 : (-1)");
  assert.deepEqual(toTokens(""), []);
});
