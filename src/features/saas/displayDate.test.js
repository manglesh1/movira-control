import test from 'node:test';
import assert from 'node:assert/strict';
import { formatControlDate } from './displayDate.js';
test('invoice calendar dates stay literal across viewer timezones', () => {
  const previous = process.env.TZ;
  try {
    for (const zone of ['America/Toronto', 'Asia/Kolkata']) {
      process.env.TZ = zone;
      assert.equal(formatControlDate('2026-12-08'), 'Dec 8, 2026');
    }
    assert.equal(formatControlDate('bad'), '-');
    process.env.TZ = 'America/Toronto';
    assert.equal(formatControlDate('2026-12-08T01:00:00Z'), 'Dec 7, 2026');
  } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
});
