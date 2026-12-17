import test from "node:test";
import assert from "node:assert/strict";
import { PRESETS, runFormulaSet, sampleLookback, validateFormulaSet } from "./payFormula.js";

// The server copy (aeroSportsAdmin services/workforce/payFormula.js) has the
// full tests; these check the preview copy gives the same answers.
test("templates are valid and the Ontario template splits a 50-hour week", () => {
  for (const preset of PRESETS) assert.deepEqual(validateFormulaSet(preset), [], preset.name);
  const ontario = PRESETS.find((preset) => preset.id === "on");
  assert.deepEqual(runFormulaSet(ontario, { dayHours: [10, 10, 10, 10, 10] }).outputs, { regular_hours: 44, overtime_hours: 6, double_time_hours: 0 });
});

test("a formula that pays every hour at 1.5 is rejected", () => {
  const errors = validateFormulaSet({ id: "x", name: "X", lines: [
    { name: "overtime_hours", expression: "week_hours > 44 ? week_hours * 1.5 : 0" },
    { name: "regular_hours", expression: "week_hours > 44 ? 0 : week_hours" },
  ] });
  assert.match(errors[0], /must equal week_hours/);
});

const rated = (days, extra = {}) => days.map((_, index) => ({ rate: 20, vacationPayPercent: 4, ...(extra[index] || {}) }));
const ratedLookback = (weekly) => { const dayHours = sampleLookback(weekly, 28); return { dayHours, dayRates: dayHours.map(() => 20), dayVacation: dayHours.map(() => 4) }; };

test("Ontario template: premium holiday hours left out of overtime, holiday pay from wages and vacation pay", () => {
  const ontario = PRESETS.find((preset) => preset.id === "on");
  const dayHours = [10, 10, 10, 10, 10, 0, 8];
  const result = runFormulaSet(ontario, { dayHours, premiumHolidayHours: 8, overtimeExcludedHours: 8, lookback: ratedLookback(40),
    days: rated(dayHours, { 6: { isHoliday: true, isStatHoliday: true, holidayHours: 8, statHolidayHours: 8, premiumHolidayHours: 8 } }) });
  assert.equal(result.outputs.overtime_hours, 6);
  assert.deepEqual(result.extraHours.filter((item) => item.hours > 0).map((item) => [item.name, item.kind, item.dayIndex, Math.round(item.hours * 100) / 100, item.multiplier]), [
    ["overtime_premium", "hours", 6, 6, 0.5], ["holiday_worked_premium", "hours", 6, 8, 0.5], ["stat_holiday_pay", "amount", 6, 166.4, null],
  ]);
});

test("a rate needed for holiday pay that is missing stops the calculation; other weeks don't need it", () => {
  const ontario = PRESETS.find((preset) => preset.id === "on");
  const lookback = { ...ratedLookback(40), dayRates: Array(28).fill(null) };
  assert.throws(() => runFormulaSet(ontario, { dayHours: [8, 8, 8, 8, 0, 0, 0], lookback, days: rated([1, 1, 1, 1, 1, 1, 1], { 4: { isHoliday: true, isStatHoliday: true, entitlementHours: 8 } }) }),
    (error) => error.code === "rate_missing");
  const plain = runFormulaSet(ontario, { dayHours: [8, 8, 8, 8, 8, 0, 0], lookback, days: rated([1, 1, 1, 1, 1, 1, 1]) });
  assert.equal(plain.outputs.regular_hours, 40);
});

test("rate functions only in extra lines; amount lines take no multiplier", () => {
  const base = PRESETS.find((preset) => preset.id === "on").lines;
  assert.match(validateFormulaSet({ id: "x", name: "X", lines: [...base, { name: "wages", expression: "regular_wages_last_days(28)" }] })[0], /only be used in extra lines/);
  assert.match(validateFormulaSet({ id: "x", name: "X", lines: base, extraLines: [{ name: "pay", label: "Pay", per: "day", kind: "amount", multiplier: 2, expression: "day_rate" }] })[0], /multiplier is for hours lines/);
  assert.deepEqual(validateFormulaSet({ id: "x", name: "X", lines: base, extraLines: [{ name: "pay", label: "Pay", per: "day", kind: "amount", type: "other", expression: "day_rate * is_holiday" }] }), []);
});

test("look-back functions take a typed number of days", () => {
  const base = PRESETS.find((preset) => preset.id === "on").lines;
  const withExtra = (expression) => ({ id: "x", name: "X", lines: base, extraLines: [{ name: "pay", label: "Pay", per: "week", expression }] });
  assert.deepEqual(validateFormulaSet(withExtra("hours_last_days(14) / 10")), []);
  assert.match(validateFormulaSet(withExtra("hours_last_days(week_hours)"))[0], /number of days from 1 to 366/);
  assert.match(validateFormulaSet(withExtra("hours_last_days(2.5)"))[0], /number of days/);
  // 8 hours on weekdays: 14 days hold 10 worked days.
  const result = runFormulaSet(withExtra("hours_last_days(14) + days_worked_last_days(14)"), { dayHours: [8], lookback: { dayHours: sampleLookback(40, 30) } });
  assert.equal(result.extraHours[0].hours, 80 + 10);
});
