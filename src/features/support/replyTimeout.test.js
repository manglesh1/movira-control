import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withTimeout } from './replyTimeout.js';

test('resolves with the request result when it finishes in time', async () => {
  assert.deepEqual(await withTimeout(Promise.resolve({ ok: true }), 50), { ok: true });
});

test('rejects with a visible timeout error when a request never settles', async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 20, 'Too slow'), error => error.code === 'REPLY_TIMEOUT' && error.message === 'Too slow');
});

test('passes through a rejection from the request itself', async () => {
  await assert.rejects(withTimeout(Promise.reject(Object.assign(new Error('Bad'), { status: 400 })), 50), error => error.status === 400);
});
