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


test('a timeout aborts a real pending mutation and releases its loading state', async () => {
  const { configureStore } = await import('@reduxjs/toolkit');
  const { createApi } = await import('@reduxjs/toolkit/query');
  const api = createApi({ reducerPath: 'timeoutTest', baseQuery: () => new Promise(() => {}),
    endpoints: builder => ({ reply: builder.mutation({ query: body => body }) }) });
  const store = configureStore({ reducer: { [api.reducerPath]: api.reducer }, middleware: getDefault => getDefault().concat(api.middleware) });
  const request = store.dispatch(api.endpoints.reply.initiate({ message: 'Retain this draft' }));
  try {
    assert.equal(api.endpoints.reply.select(request.requestId)(store.getState()).isLoading, true);
    await assert.rejects(withTimeout(request.unwrap(), 20, 'Unknown server outcome', () => request.abort()),
      error => error.code === 'REPLY_TIMEOUT' && error.message === 'Unknown server outcome');
    await request;
    const state = api.endpoints.reply.select(request.requestId)(store.getState());
    assert.equal(state.isLoading, false);
    assert.equal(state.error.name, 'AbortError');
  } finally { store.dispatch(api.util.resetApiState()); }
});

test('completed and rejected requests do not trigger cancellation', async () => {
  let aborts = 0;
  await withTimeout(Promise.resolve('saved'), 10, 'timeout', () => aborts++);
  await assert.rejects(withTimeout(Promise.reject(new Error('Rejected')), 10, 'timeout', () => aborts++));
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(aborts, 0);
});

test('a cancellation failure preserves the timeout warning', async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 10, 'Check whether the reply saved', () => { throw Error('Abort failed'); }),
    error => error.code === 'REPLY_TIMEOUT' && error.message === 'Check whether the reply saved');
});
