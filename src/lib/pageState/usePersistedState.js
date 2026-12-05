// usePersistedState: a drop-in replacement for useState that remembers the
// value per user, park and page (see pageStateStore.js).
//
//   const [filters, setFilters, resetFilters] = usePersistedState(
//     PAGE_STATE_KEYS.bookings, "filters", DEFAULT_FILTERS,
//     { fromUrl: (params) => params.get("staffUserId") ? { staffUserId: params.get("staffUserId") } : undefined },
//   );
//
// Rules that keep it fast and safe:
//  * The remembered value is read while the component is first created, so
//    the page's first request already uses it (no fetch with defaults first).
//  * Filters in the address bar (deep links) win over remembered ones, and are
//    remembered in turn.
//  * Bump `version` when a page's state changes shape; older state is ignored.
//  * Do not use this for free-text search or the current page number.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import Cookies from "js-cookie";
import {
  coerceToDefault,
  pageStateStorageKey,
  readPageField,
  writePageField,
} from "./pageStateStore.js";

function currentLocationId() {
  try {
    return Cookies.get("locationId") || "";
  } catch {
    return "";
  }
}

function currentSearchParams() {
  try {
    return new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  } catch {
    return new URLSearchParams();
  }
}

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function resolveInitialPageValue({ storageKey, field, defaultValue, version, fromUrl, validate, persist = true }) {
  if (!persist) return { value: defaultValue, fromLink: false };
  let value = coerceToDefault(readPageField(storageKey, field, version), defaultValue);
  if (typeof validate === "function") {
    const checked = validate(value);
    value = checked === undefined ? defaultValue : coerceToDefault(checked, defaultValue);
  }
  let fromLink = false;
  if (typeof fromUrl === "function") {
    const override = fromUrl(currentSearchParams());
    if (override !== undefined) {
      fromLink = true;
      // A deep link sets exactly the filters it names; the rest start clean.
      value = isPlainObject(defaultValue)
        ? coerceToDefault({ ...defaultValue, ...override }, defaultValue)
        : coerceToDefault(override, defaultValue);
    }
  }
  return { value, fromLink };
}

export function usePageStorageKey(pageKey) {
  const userId = useSelector((state) => state.auth?.user?.user_id ?? state.auth?.user?.id ?? "");
  const locationId = currentLocationId();
  return useMemo(() => pageStateStorageKey({ userId, locationId }, pageKey), [userId, locationId, pageKey]);
}

export default function usePersistedState(pageKey, field, defaultValue, options = {}) {
  // persist: false makes this behave exactly like useState (for shared
  // components that only remember state when given a key).
  const { version = 1, fromUrl, validate, persist = true } = options;
  const storageKey = usePageStorageKey(pageKey);

  // Defaults are usually object literals created on every render; keep the first.
  const defaultRef = useRef(defaultValue);
  const initial = useRef(null);
  if (initial.current === null) {
    initial.current = resolveInitialPageValue({
      storageKey, field, defaultValue: defaultRef.current, version, fromUrl, validate, persist,
    });
  }

  const [value, setValue] = useState(initial.current.value);

  const skipNextWrite = useRef(!initial.current.fromLink);
  useEffect(() => {
    if (skipNextWrite.current) {
      skipNextWrite.current = false;
      return;
    }
    if (persist) writePageField(storageKey, field, version, value);
  }, [storageKey, field, version, value, persist]);

  // Back to the page's defaults; they are remembered like any other choice.
  const reset = useCallback(() => setValue(defaultRef.current), []);

  return [value, setValue, reset];
}

/**
 * Wraps a filter setter so the list returns to page 1 in the same update.
 * Use instead of an effect that calls setPage(1) when filters change, which sends a
 * request for the old page with the new filters and then another for page 1.
 */
export function resettingPage(setter, setPage) {
  return (value) => {
    setter(value);
    setPage(1);
  };
}

/**
 * A page number that goes back to 1 in the same render whenever `deps`
 * change, so a list never requests the old page with new filters first.
 * Use where many controls feed one list and wrapping each setter is awkward.
 *
 *   const [page, setPage] = usePageResetOn([dateScope, statusFilter]);
 */
export function usePageResetOn(deps) {
  const signature = JSON.stringify(deps);
  const [state, setState] = useState({ signature, page: 1 });
  const page = state.signature === signature ? state.page : 1;
  const setPage = useCallback(
    (next) => setState((current) => {
      const currentPage = current.signature === signature ? current.page : 1;
      return { signature, page: typeof next === "function" ? next(currentPage) : next };
    }),
    [signature]
  );
  return [page, setPage];
}
