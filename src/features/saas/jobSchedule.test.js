import test from "node:test";
import assert from "node:assert/strict";
import { readSchedule, scheduleValue, describeSchedule, cronShapeValid, intervals } from "./jobSchedule.js";

test("presets retain the distinction between seconds and minutes", () => {
  for (const [mode, values] of Object.entries(intervals)) {
    for (const every of values) {
      const expression = scheduleValue({ mode, every });
      assert.deepEqual(readSchedule(expression), { mode, every });
      assert.equal(expression.split(" ").length, mode === "Seconds" ? 6 : 5);
    }
  }
  assert.equal(describeSchedule("*/5 * * * * *"), "Every 5 seconds");
  assert.equal(describeSchedule("*/5 * * * *"), "Every 5 minutes");
});

test("hourly and daily schedules preserve clock offsets including midnight", () => {
  for (const expression of ["0 * * * *", "45 * * * *", "0 0 * * *", "59 23 * * *", "5 8 * * *"]) {
    assert.equal(scheduleValue(readSchedule(expression)), expression);
  }
  assert.equal(describeSchedule("5 8 * * *"), "Daily at 08:05");
  assert.equal(describeSchedule("5 * * * *"), "Every hour at :05");
});

test("custom schedules retain their original expression, including nonuniform intervals", () => {
  for (const custom of ["*/7 * * * *", "10 6 * * MON-FRI", "0 */5 * * * *", "0,30 9 * * 1-5"]) {
    assert.equal(readSchedule(custom).mode, "Custom");
    assert.equal(scheduleValue({ mode: "Custom", custom }), custom);
    assert.equal(cronShapeValid(custom), true);
  }
  for (const bad of ["", "* * * *", "*/0 * * * *", "* * * * * * *", "@daily", "5 * * * ?"]) {
    assert.equal(cronShapeValid(bad), false);
  }
});
