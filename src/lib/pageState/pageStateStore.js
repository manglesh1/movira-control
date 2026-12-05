// Remembered page state (filters, sort, rows per page) for the admin app.
//
// Each page's state is kept in this browser's localStorage under one key per
// user, park and page:
//
//   movira:page:1:<userId>:<locationId>:<pageKey>
//
// so one person's filters never show up for another user on a shared
// front-desk computer, and park-specific ids (activities, staff, areas) never
// leak into another park. Everything is removed at logout.
//
// Reads are served from an in-memory copy, so returning to a page is instant
// and synchronous (the first request already carries the remembered filters).
// Writes are batched: the copy updates at once and storage is written a moment
// later, or immediately when the tab is hidden or closed.
//
// Never store free-text search here: it can hold customer names, emails and
// phone numbers. Pages keep search boxes in ordinary component state.

export const PAGE_STATE_PREFIX = "movira:page:";
const FORMAT = 1;
const MAX_RECORD_CHARS = 8 * 1024;
const FLUSH_DELAY_MS = 400;

let storageOverride = null;
const cache = new Map(); // storage key -> { fields: { [field]: { v, value } } }
const dirty = new Set();
let flushTimer = null;

function storage() {
  if (storageOverride) return storageOverride;
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Test hook: swap the storage backend and drop the in-memory copy. */
export function setPageStateStorageForTests(fake) {
  storageOverride = fake || null;
  cache.clear();
  dirty.clear();
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = null;
}

export function pageStateStorageKey({ userId, locationId } = {}, pageKey) {
  const user = String(userId || "anon");
  const park = String(locationId || "none");
  return `${PAGE_STATE_PREFIX}${FORMAT}:${user}:${park}:${pageKey}`;
}

function loadRecord(key) {
  if (cache.has(key)) return cache.get(key);
  let record = { fields: {} };
  try {
    const raw = storage()?.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && parsed.fields && typeof parsed.fields === "object") {
        record = { fields: { ...parsed.fields } };
      }
    }
  } catch {
    // Unreadable or blocked storage: behave as if nothing was remembered.
  }
  cache.set(key, record);
  return record;
}

/** The remembered value, or undefined when there is none for this version. */
export function readPageField(key, field, version = 1) {
  const entry = loadRecord(key).fields[field];
  if (!entry || entry.v !== version) return undefined;
  return entry.value;
}

export function writePageField(key, field, version, value) {
  const record = loadRecord(key);
  const previous = record.fields[field];
  if (previous && previous.v === version && sameJson(previous.value, value)) return;
  record.fields[field] = { v: version, value };
  markDirty(key);
}

export function removePageField(key, field) {
  const record = loadRecord(key);
  if (!(field in record.fields)) return;
  delete record.fields[field];
  markDirty(key);
}

function sameJson(a, b) {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

function markDirty(key) {
  dirty.add(key);
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushPageState();
  }, FLUSH_DELAY_MS);
}

/** Write pending changes to storage now. */
export function flushPageState() {
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = null;
  const store = storage();
  for (const key of dirty) {
    const record = cache.get(key);
    try {
      if (!record || !Object.keys(record.fields).length) {
        store?.removeItem(key);
        continue;
      }
      const serialized = JSON.stringify(record);
      // Page state is small by design; anything this large is a bug, not a filter.
      if (serialized.length > MAX_RECORD_CHARS) {
        store?.removeItem(key);
        continue;
      }
      store?.setItem(key, serialized);
    } catch {
      // Storage full or blocked: keep the in-memory copy for this visit only.
    }
  }
  dirty.clear();
}

/** Forget every remembered page state (logout, or another tab logged out). */
export function clearAllPageState() {
  cache.clear();
  dirty.clear();
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = null;
  const store = storage();
  if (!store) return;
  try {
    const keys = [];
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index);
      if (key && key.startsWith(PAGE_STATE_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => store.removeItem(key));
  } catch {
    // ignore
  }
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  window.addEventListener("pagehide", flushPageState);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushPageState();
  });
}

// ── Validation ──────────────────────────────────────────────────────────
// A remembered value is used only if it has the same shape as the page's
// default. Unknown keys are dropped and missing keys fall back to the
// default, so a page whose filters changed never crashes on old state.

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isPrimitive = (value) =>
  value === null || ["string", "number", "boolean"].includes(typeof value);

export function coerceToDefault(stored, fallback) {
  if (stored === undefined) return fallback;
  if (Array.isArray(fallback)) {
    if (!Array.isArray(stored)) return fallback;
    return stored.filter(isPrimitive);
  }
  if (isPlainObject(fallback)) {
    if (!isPlainObject(stored)) return fallback;
    const result = {};
    for (const [key, value] of Object.entries(fallback)) {
      result[key] = coerceToDefault(stored[key], value);
    }
    return result;
  }
  if (fallback === null || fallback === undefined) {
    return isPrimitive(stored) ? stored : fallback;
  }
  if (typeof fallback === "number") {
    return typeof stored === "number" && Number.isFinite(stored) ? stored : fallback;
  }
  return typeof stored === typeof fallback ? stored : fallback;
}
