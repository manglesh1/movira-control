import Tooltip from "../Tooltip";
// AeroDataGrid — reusable table card with the cashier-DNA chunky look.
// One source of truth for tables in the admin redesign; pages pass column
// definitions + data and get header / pagination / loading / empty states.
//
// Props
//   columns: [{
//     key,                       // unique
//     label,                     // header text
//     align?: "left"|"center"|"right",
//     width?: number|string,
//     headerStyle?: object,
//     cellStyle?: object,
//     render?: (row) => ReactNode,    // override cell renderer
//     accessor?: (row) => any,        // fallback value extractor (default: row[key])
//   }]
//   data: array of row objects
//   rowKey: (row) => string|number
//   isCancelledRow?: (row) => boolean
//   rowActions?: (row) => ReactNode    // rendered into the right-most "actions" cell when actions=true
//   actions?: boolean                  // show actions column
//   title?: ReactNode                  // card head left side
//   headerExtras?: ReactNode           // card head right side
//   loading?: boolean
//   bodyLoading?: boolean              // overlay only the scrollable rows area
//   emptyTitle / emptyHint?: string
//   pagination?: {
//     page, pageSize, total, onPageChange, onPageSizeChange?, pageSizeOptions?
//   }
//   truncateAt?: number               // cell text longer than this shows "…" and the full text on hover (default 200; 0 = off; column truncate: false opts out)
//   enableViews?: boolean              // "View" menu: layout, saved views (default true)
//   enableColumnFilters?: boolean      // filter box in each column header (default true)
//   columnFilterState?: { value, onChange, server? }
//                                      // the page owns the column filters (e.g. to send them to the
//                                      // server with its other filters). server: true = the rows
//                                      // given are already filtered, so the grid does not filter them.
//   onExportAll?: () => Promise<rows>  // export fetches every matching row instead of the loaded ones
//   grouping?: {                       // optional custom choices alongside automatic column grouping
//     value?, onChange?, options?,      // controlled selection and custom choices tied to a columnKey
//     groupRows: (rows) => [{ key, label, tone?, rows }] | null,  // null = plain list
//     summaryText?: (group) => string, // shown after the label, e.g. "3 bookings / 36 guests"
//     collapsedKeys?: string[], onToggleGroup?: (key) => void,
//     exportColumnLabel?: string,      // CSV/Excel: first column holding the group label
//   }                                  // Groups the rows on the current page; paging is unchanged.
//                                      // Exports follow the groups (PDF: a heading row with the summary per group).
//
//   sorting?: { sortBy, sortDirection, onSortChange, sorts?, onSortsChange? }
//                                      // server sorting. sortBy / onSortChange carry the primary
//                                      // sort as before; sorts ([{ key, dir }], primary first) and
//                                      // onSortsChange(next) add sorting by up to 3 columns.
//                                      // Without onSortsChange, shift-click sorts by one column.
//
// Headers show the label only, plus the sort arrow (and 1 / 2 / 3 when sorted
// by several columns) and a funnel when the column is filtered. Click sorts
// ascending → descending → off; shift-click (or Shift+Enter) adds a column to
// the sort. The ⋮ button (or right-click on the header) opens the column
// menu: sort, filter, pin to the left, hide. Right-click a cell to filter to
// or exclude its value. Active filters show as chips in the footer.
//
// Per column: disableSort / filterable: false opt a column out. On grids with
// server sorting (`sorting`), only columns marked sortable: true sort (on the
// server). Without `sorting`, sortable: false opts a column out. Without
// columnFilterState.server, column filters filter the rows on screen (the
// current page when the server pages the list).
//
// Remembered per user and park when prefsKey is set: column widths (drag the
// header edge), order, pinned columns, layout (auto / fit / scroll), collapsed
// actions, sort, column filters, and named saved views (which keep all of it).

import { Children, cloneElement, isValidElement, memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Ic from "./AeroIcons";
import AeroSearchablePopover from "./AeroSearchablePopover";
import PopoverCaret from "../common/PopoverCaret";
import {
  exportToCSV as utilExportToCSV,
  exportToExcel as utilExportToExcel,
  exportToPDF as utilExportToPDF,
} from "../common/data-grid/dataGridUtils";
import { t } from "../../i18n/index.js";
import { dateLocale as appDateLocale } from "../../i18n/index.js";
import { t as i18nT } from "../../i18n/index.js";
import usePersistedState from "../../lib/pageState/usePersistedState.js";
import "./aeroDataGrid.css";

// ── Column visibility persistence ──────────────────────────────────────
// Seeds hidden set from localStorage if a prefsKey is provided, otherwise
// from each column's `defaultVisible: false` (one-time default; user can
// re-show via the Columns popover).
const loadHiddenCols = (prefsKey, columns) => {
  if (prefsKey) {
    try {
      const raw = localStorage.getItem(`aero.grid.hidden.${prefsKey}`);
      if (raw != null) return new Set(JSON.parse(raw));
    } catch { /* fall through */ }
  }
  const seed = new Set();
  for (const c of columns || []) {
    if (c.defaultVisible === false && !c.locked) seed.add(c.key);
  }
  return seed;
};
const saveHiddenCols = (prefsKey, set) => {
  if (!prefsKey) return;
  try { localStorage.setItem(`aero.grid.hidden.${prefsKey}`, JSON.stringify(Array.from(set))); }
  catch { /* noop */ }
};

// Export helpers wrap the shared dataGridUtils so AeroDataGrid and the
// legacy DataGrid produce identical files for the same column defs.

const px = (value) => (typeof value === "number" ? `${value}px` : value);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const getColumnFamily = (col) => {
  const key = String(col.key || "").toLowerCase();
  const label = String(col.label || "").toLowerCase();
  const token = `${key} ${label}`;
  if (token.includes("email")) return "email";
  if (token.includes("phone") || token.includes("mobile")) return "phone";
  if (token.includes("time")) return "time";
  if (token.includes("name") || token.includes("customer")) return "name";
  if (token.includes("spend") || token.includes("promo") || token.includes("total") || token.includes("amount") || token.includes("price")) return "money";
  if (token.includes("date") || token.includes("visit") || token.includes("joined") || token.includes("created") || token.includes("updated")) return "date";
  if (token.includes("count") || token.includes("bookings") || token.includes("visits") || col.numeric) return "number";
  if (token.includes("status") || token.includes("waiver")) return "status";
  return "text";
};

const columnBounds = {
  name: { min: 170, max: 320 },
  email: { min: 210, max: 340 },
  phone: { min: 128, max: 170 },
  time: { min: 132, max: 180 },
  money: { min: 110, max: 160 },
  date: { min: 126, max: 176 },
  number: { min: 76, max: 112 },
  status: { min: 96, max: 144 },
  text: { min: 100, max: 220 },
};

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

const readColumnText = (col, row) => {
  if (!row) return "";
  try {
    const value = col.exportValue ? col.exportValue(row) : col.accessor ? col.accessor(row) : row[col.key];
    if (value == null || typeof value === "object") return "";
    return String(value);
  } catch {
    return "";
  }
};

const inferColumnWidth = (col, rows) => {
  if (col.width) return px(col.width);
  const family = getColumnFamily(col);
  const bounds = columnBounds[family] || columnBounds.text;
  const min = Number(col.minWidth) || bounds.min;
  const max = Number(col.maxWidth) || bounds.max;
  const samples = (rows || []).slice(0, 25);
  const labelLength = String(col.label || "").length;
  const longestValue = Math.max(0, ...samples.map((row) => readColumnText(col, row).length));
  const charWidth = family === "email" ? 7 : family === "number" ? 6 : 6.7;
  const padding = col.compact ? 26 : 34;
  const headerWidth = Math.round(labelLength * 8.4 + padding);
  const valueWidth = Math.round(longestValue * charWidth + padding);
  return `${clamp(Math.max(headerWidth, valueWidth), min, max)}px`;
};

const countActionControls = (node) => {
  if (node == null || typeof node === "boolean") return 0;
  if (Array.isArray(node)) return node.reduce((sum, child) => sum + countActionControls(child), 0);
  if (!isValidElement(node)) return 0;
  const className = String(node.props?.className || "");
  const isControl = node.type === "button" || className.includes("icon-btn");
  return (isControl ? 1 : 0) + Children.toArray(node.props?.children).reduce((sum, child) => sum + countActionControls(child), 0);
};

// Plain text of a rendered cell (for filtering, sorting and the hover popup).
const nodeText = (value) => {
  if (value == null || typeof value === "boolean") return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(nodeText).filter(Boolean).join(" ");
  if (isValidElement(value)) return nodeText(value.props.children);
  return "";
};

// Fewer columns than this fit the screen; this many or more scroll sideways.
const AUTO_FIT_MAX_COLUMNS = 8;
const MIN_COLUMN_WIDTH = 60;
const COLLAPSED_ACTIONS_WIDTH = 64;
const EMPTY_LAYOUT = Object.freeze({ widths: {}, order: [], pinned: [], scrollMode: "auto", actionsExpanded: false, filters: {}, activeViewId: "" });
const SCROLL_MODES = ["auto", "fit", "scroll"];
// Sorting by more columns than this is refused (the server takes 3 too).
const MAX_SORTS = 3;
const COLUMN_MENU_WIDTH = 260;
const CELL_MENU_WIDTH = 240;

const parseJson = (raw, fallback) => {
  if (!raw) return fallback;
  try { return JSON.parse(raw) ?? fallback; } catch { return fallback; }
};
const isPlainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const cleanWidths = (value) => Object.fromEntries(Object.entries(isPlainObject(value) ? value : {})
  .filter(([, width]) => Number.isFinite(width) && width >= MIN_COLUMN_WIDTH)
  .map(([key, width]) => [key, Math.round(width)]));
const cleanFilters = (value) => Object.fromEntries(Object.entries(isPlainObject(value) ? value : {})
  .filter(([, text]) => typeof text === "string" && text.trim()));
const cleanOrder = (value) => (Array.isArray(value) ? [...new Set(value.filter((key) => typeof key === "string"))].slice(0, 200) : []);
// Columns in the user's order. Locked columns stay first; columns the user has
// never moved (e.g. added later) keep their place after the ordered ones.
const orderColumns = (columns, order) => {
  if (!order.length) return columns;
  const byKey = new Map(columns.map((col) => [col.key, col]));
  const ordered = order.map((key) => byKey.get(key)).filter(Boolean);
  const rest = columns.filter((col) => !order.includes(col.key));
  const all = [...ordered, ...rest];
  return [...all.filter((col) => col.locked), ...all.filter((col) => !col.locked)];
};
// Pinned columns come right after the locked ones, in the order they were pinned.
const pinColumns = (columns, pinned) => {
  if (!pinned.length) return columns;
  const pins = pinned.map((key) => columns.find((col) => col.key === key && !col.locked)).filter(Boolean);
  const pinnedKeys = new Set(pins.map((col) => col.key));
  return [
    ...columns.filter((col) => col.locked),
    ...pins,
    ...columns.filter((col) => !col.locked && !pinnedKeys.has(col.key)),
  ];
};
// Sorts as [{ key, dir: "asc" | "desc" }], primary first, each column once.
const normalizeSorts = (value) => {
  const seen = new Set();
  return (Array.isArray(value) ? value : [])
    .map((item) => (isPlainObject(item) ? { key: item.key ?? item.sortBy, dir: item.dir ?? item.sortDirection } : null))
    .filter((item) => item && typeof item.key === "string" && item.key && !seen.has(item.key) && seen.add(item.key))
    .map(({ key, dir }) => ({ key, dir: String(dir).toLowerCase() === "desc" ? "desc" : "asc" }))
    .slice(0, MAX_SORTS);
};
// Sorts kept in a saved view; older views kept one sort as localSort / sort.
const viewSorts = (state) => {
  if (Array.isArray(state?.sorts)) return normalizeSorts(state.sorts);
  if (state?.localSort?.sortBy) return normalizeSorts([state.localSort]);
  if (state?.sort?.sortBy) return normalizeSorts([state.sort]);
  return [];
};
const normalizeLayout = (value) => {
  const source = isPlainObject(value) ? value : {};
  return {
    widths: cleanWidths(source.widths),
    order: cleanOrder(source.order),
    pinned: cleanOrder(source.pinned).slice(0, 20),
    scrollMode: SCROLL_MODES.includes(source.scrollMode) ? source.scrollMode : "auto",
    // Row actions start collapsed (one ⋯ button); users can expand them.
    actionsExpanded: source.actionsExpanded === true,
    filters: cleanFilters(source.filters),
    activeViewId: typeof source.activeViewId === "string" ? source.activeViewId : "",
  };
};
const normalizeViews = (value) => (Array.isArray(value) ? value : [])
  .filter((view) => view && typeof view.id === "string" && typeof view.name === "string" && isPlainObject(view.state))
  .slice(0, 30);

// Compare for sorting: numbers (incl. "$1,200.50") numerically, everything else
// as text with numbers inside compared naturally ("2026-11-02" < "2026-11-14").
const NUMERIC_TEXT = /^-?[\d,]*\.?\d+$/;
const compareValues = (a, b) => {
  if (typeof a === "number" && typeof b === "number") return a - b;
  const sa = String(a).trim();
  const sb = String(b).trim();
  const na = sa.replace(/[$€£₹,\s%]/g, "");
  const nb = sb.replace(/[$€£₹,\s%]/g, "");
  if (NUMERIC_TEXT.test(na) && NUMERIC_TEXT.test(nb)) return parseFloat(na) - parseFloat(nb);
  return sa.localeCompare(sb, appDateLocale, { numeric: true, sensitivity: "base" });
};

// Number columns filter by comparison. Stored as "num:<op>:<a>:<b>" so a
// filter stays plain text in the saved layout.
const NUMBER_OPS = ["eq", "ne", "gt", "gte", "lt", "lte", "between"];
const NUMBER_OP_SYMBOL = { eq: "=", ne: "≠", gt: ">", gte: "≥", lt: "<", lte: "≤", between: "↔" };
const numberFromText = (text) => {
  const cleaned = String(text ?? "").replace(/[$€£₹,\s%]/g, "");
  return NUMERIC_TEXT.test(cleaned) ? parseFloat(cleaned) : NaN;
};
const parseNumberFilter = (value) => {
  if (typeof value !== "string" || !value.startsWith("num:")) return null;
  const [, op = "eq", a = "", b = ""] = value.split(":");
  return { op: NUMBER_OPS.includes(op) ? op : "eq", a, b };
};
const encodeNumberFilter = ({ op, a, b }) => `num:${op}:${a ?? ""}:${b ?? ""}`;
const numberFilterMatches = ({ op, a, b }, n) => {
  const x = parseFloat(a);
  const y = parseFloat(b);
  if (Number.isNaN(n)) return false;
  switch (op) {
    case "ne": return n !== x;
    case "gt": return n > x;
    case "gte": return n >= x;
    case "lt": return n < x;
    case "lte": return n <= x;
    case "between": return n >= Math.min(x, Number.isNaN(y) ? x : y) && n <= Math.max(x, Number.isNaN(y) ? Infinity : y);
    default: return n === x;
  }
};
// Date columns: on / before / after / between, stored as "date:<op>:<from>:<to>"
// with YYYY-MM-DD values. Cell text is read as ISO first ("2026-11-14"), then
// as a written date ("Nov 15, 2026", "13 Nov 2026").
const DATE_OPS = ["on", "before", "after", "between"];
const DATE_OP_SYMBOL = { on: "=", before: "<", after: ">", between: "↔" };
const pad2 = (n) => String(n).padStart(2, "0");
const dateFromText = (text) => {
  const value = String(text ?? "").trim();
  if (!value || value === "—" || value === "-") return "";
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  if (!/[a-z]/i.test(value) && !/[/.]/.test(value)) return ""; // plain numbers are not dates
  const firstPart = value.split(/\s+[-–]\s+/)[0];
  const parsed = Date.parse(firstPart);
  if (Number.isNaN(parsed)) return "";
  const date = new Date(parsed);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
};
const parseDateFilter = (value) => {
  if (typeof value !== "string" || !value.startsWith("date:")) return null;
  const [, op = "on", a = "", b = ""] = value.split(":");
  return { op: DATE_OPS.includes(op) ? op : "on", a, b };
};
const encodeDateFilter = ({ op, a, b }) => `date:${op}:${a ?? ""}:${b ?? ""}`;
const dateFilterMatches = ({ op, a, b }, day) => {
  if (!day) return false;
  switch (op) {
    case "before": return day < a;
    case "after": return day > a;
    case "between": {
      const end = b || a;
      return day >= (a < end ? a : end) && day <= (a < end ? end : a);
    }
    default: return day === a;
  }
};

// Text columns: "contains" is the plain text (as before); equals / not equals
// (any case) are "text:eq:<v>" / "text:ne:<v>", set from a cell's menu.
const TEXT_OPS = ["contains", "eq", "ne"];
const TEXT_EXACT = /^text:(eq|ne):/;
const parseTextFilter = (value) => {
  const text = typeof value === "string" ? value : "";
  const exact = text.match(TEXT_EXACT);
  return exact ? { op: exact[1], text: text.slice(exact[0].length) } : { op: "contains", text };
};
const encodeTextFilter = ({ op, text }) => (op === "eq" || op === "ne" ? `text:${op}:${text ?? ""}` : text ?? "");

const describeFilter = (value) => {
  const dateFilter = parseDateFilter(value);
  if (dateFilter) {
    const { op, a, b } = dateFilter;
    return op === "between" ? `${a} – ${b || "…"}` : `${DATE_OP_SYMBOL[op]} ${a}`;
  }
  const numberFilter = parseNumberFilter(value);
  if (!numberFilter) {
    const { op, text } = parseTextFilter(value);
    if (op === "eq") return `= ${text.trim()}`;
    if (op === "ne") return `≠ ${text.trim()}`;
    return `“${text.trim()}”`;
  }
  const { op, a, b } = numberFilter;
  return op === "between" ? `${a} – ${b || "…"}` : `${NUMBER_OP_SYMBOL[op]} ${a}`;
};

const MoreIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" />
  </svg>
);
const KebabIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" />
  </svg>
);
const SortHintIcon = () => (
  <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 13V3M2.5 5.5 5 3l2.5 2.5M11 3v10M8.5 10.5 11 13l2.5-2.5" />
  </svg>
);
// Sorted column: a filled triangle in the theme colour (up = ascending).
const SortArrow = ({ dir }) => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="a-data-grid-sort-arrow">
    <path d={dir === "desc" ? "M1 2.5h8L5 8.5z" : "M1 7.5h8L5 1.5z"} fill="currentColor" />
  </svg>
);
const FunnelIcon = () => (
  <svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true">
    <path d="M1.5 2h13l-5 6.2V14l-3-1.5V8.2z" fill="currentColor" />
  </svg>
);

const inferActionColumnWidth = (rows, rowActions) => {
  if (!rowActions) return 104;
  const maxControls = Math.max(
    1,
    ...(rows || []).slice(0, 8).map((row) => countActionControls(rowActions(row)))
  );
  return clamp(maxControls * 36 + 28, 96, 248);
};

const getFloatingPopoverPosition = (rect, estimatedHeight = 360) => {
  const gap = 8;
  const viewportHeight = typeof window === "undefined" ? 900 : window.innerHeight;
  const spaceBelow = viewportHeight - rect.bottom - gap;
  const opensAbove = spaceBelow < estimatedHeight && rect.top > spaceBelow;
  const right = Math.max(12, (typeof window === "undefined" ? 1280 : window.innerWidth) - rect.right);
  const arrowOffset = Math.max(20, Math.min(54, rect.width / 2));
  return opensAbove
    ? { bottom: Math.max(12, viewportHeight - rect.top + gap), right, placement: "top", arrowOffset }
    : { top: Math.min(rect.bottom + gap, viewportHeight - 12), right, placement: "bottom", arrowOffset };
};

const getPortalHost = (node) => (
  node?.closest?.('[data-app="admin"]') ||
  document.querySelector?.('[data-app="admin"]') ||
  document.body
);

function AeroDataGrid({
  columns,
  data = [],
  rowKey,
  isCancelledRow,
  rowActions,
  actions = false,
  title,
  headerExtras,
  loading = false,
  bodyLoading = false,
  emptyTitle = t("aero:noRecordsFound"),
  emptyHint = t("aero:tryAdjustingYourFilters"),
  pagination,
  actionColumnWidth,
  // Toolbar
  prefsKey,                    // localStorage key for column visibility
  onVisibleColumnsChange,
  exportFileName = "export",   // base name (no extension) for downloads
  exportTitle = "",            // title rendered at the top of PDF exports
  enableColumns = true,        // show Columns button
  enableExport = true,         // show Export button
  // Sorting (controlled). Omit for client-side sort on `sortable` columns.
  sorting,                     // { sortBy, sortDirection, onSortChange }
  truncateAt = 200,
  enableViews = true,
  autoFit = false,
  enableColumnFilters = true,
  columnFilterState,
  onExportAll,
  grouping,
}) {
  const gridStateKey = `grid.${prefsKey || "unkeyed"}`;
  const persistGrid = Boolean(prefsKey);
  // Layout and saved views are stored as JSON text: the page-state store keeps
  // only the keys of a default object, and these hold per-column keys.
  const [layoutJson, setLayoutJson] = usePersistedState(gridStateKey, "layoutJson", "", { persist: persistGrid });
  const [viewsJson, setViewsJson] = usePersistedState(gridStateKey, "viewsJson", "", { persist: persistGrid });
  const layout = useMemo(() => normalizeLayout(parseJson(layoutJson, EMPTY_LAYOUT)), [layoutJson]);
  const savedViews = useMemo(() => normalizeViews(parseJson(viewsJson, [])), [viewsJson]);
  // Column filters live in the page when it controls them, otherwise in the grid layout.
  const controlledFilters = Boolean(columnFilterState);
  const serverFilters = Boolean(columnFilterState?.server);
  const filtersMap = useMemo(
    () => (controlledFilters ? cleanFilters(columnFilterState.value) : layout.filters),
    [controlledFilters, columnFilterState?.value, layout.filters]
  );
  const updateLayout = (change) => setLayoutJson((previous) => {
    const current = normalizeLayout(parseJson(previous, EMPTY_LAYOUT));
    const next = typeof change === "function" ? change(current) : { ...current, ...change };
    return JSON.stringify(normalizeLayout(next));
  });
  const [dragWidths, setDragWidths] = useState({});
  // ── Sorting: [{ key, dir }], primary first ──
  // Without `sorting` the grid sorts the rows itself; the sort is remembered
  // for grids that have a prefsKey (src/lib/pageState). "sort" keeps the
  // primary sort as before; "sortsJson" keeps every sorted column.
  const [localSort, setLocalSort] = usePersistedState(
    gridStateKey, "sort", { sortBy: null, sortDirection: "asc" }, { persist: persistGrid }
  );
  const [localSortsJson, setLocalSortsJson] = usePersistedState(gridStateKey, "sortsJson", "", { persist: persistGrid });
  const serverSorting = Boolean(sorting);
  // Server grids sort by several columns only when the page takes them.
  const multiSort = !serverSorting || typeof sorting.onSortsChange === "function";
  // disableSort: true opts a column out everywhere. On server-sorted grids
  // only columns marked sortable: true sort (the server sorts them).
  const canSortColumn = (col) => !col.disableSort && (serverSorting ? Boolean(col.sortable) : col.sortable !== false);
  const columnByKey = useMemo(() => new Map(columns.map((col) => [col.key, col])), [columns]);
  const requestedSorts = serverSorting
    ? (Array.isArray(sorting.sorts) && sorting.sorts.length
      ? sorting.sorts
      : sorting.sortBy ? [{ key: sorting.sortBy, dir: sorting.sortDirection }] : [])
    : (localSortsJson
      ? parseJson(localSortsJson, [])
      : localSort.sortBy ? [{ key: localSort.sortBy, dir: localSort.sortDirection }] : []);
  const sortsKey = JSON.stringify(normalizeSorts(requestedSorts)
    .filter(({ key }) => columnByKey.has(key) && canSortColumn(columnByKey.get(key)))
    .slice(0, multiSort ? MAX_SORTS : 1));
  const sorts = useMemo(() => JSON.parse(sortsKey), [sortsKey]);
  const sortIndexOf = (key) => sorts.findIndex((sort) => sort.key === key);
  const applySorts = (value) => {
    const next = normalizeSorts(value).slice(0, multiSort ? MAX_SORTS : 1);
    if (serverSorting) {
      if (sorting.onSortsChange) sorting.onSortsChange(next);
      else sorting.onSortChange?.(next[0]
        ? { sortBy: next[0].key, sortDirection: next[0].dir }
        : { sortBy: null, sortDirection: sorting.sortDirection || "desc" });
      return;
    }
    setLocalSortsJson(JSON.stringify(next));
    setLocalSort(next[0] ? { sortBy: next[0].key, sortDirection: next[0].dir } : { sortBy: null, sortDirection: "asc" });
  };
  // Click: ascending → descending → off. Add (shift-click): the column joins
  // the sort, then flips, then leaves it, keeping the other columns.
  const toggleSort = (key, add = false) => {
    const col = columnByKey.get(key);
    if (!col || !canSortColumn(col)) return;
    const index = sortIndexOf(key);
    const current = sorts[index];
    if (add && multiSort && sorts.length > 0) {
      if (!current) applySorts([...sorts.slice(0, MAX_SORTS - 1), { key, dir: "asc" }]);
      else if (current.dir === "asc") applySorts(sorts.map((sort) => (sort.key === key ? { key, dir: "desc" } : sort)));
      else applySorts(sorts.filter((sort) => sort.key !== key));
      return;
    }
    if (current && sorts.length === 1) applySorts(current.dir === "asc" ? [{ key, dir: "desc" }] : []);
    else applySorts([{ key, dir: "asc" }]);
  };
  // Text of a cell for filtering, sorting and the hover popup.
  const columnText = (col, row) => {
    const plain = readColumnText(col, row);
    if (plain) return plain;
    if (col.render) {
      try { return nodeText(col.render(row)); } catch { return ""; }
    }
    return "";
  };
  // Number columns (amounts, counts) get comparison filters; others "contains".
  // filterType: "number" | "text" on a column overrides the guess.
  // filterType: "number" | "date" | "text" on a column overrides the guess.
  const { numericColumnKeys, dateColumnKeys } = useMemo(() => {
    const numeric = new Set();
    const dates = new Set();
    const samples = data.slice(0, 25);
    for (const col of columns) {
      if (col.filterType === "text") continue;
      if (col.filterType === "number") { numeric.add(col.key); continue; }
      if (col.filterType === "date") { dates.add(col.key); continue; }
      const family = getColumnFamily(col);
      const values = samples.map((row) => columnText(col, row).trim()).filter((text) => text && text !== "—" && text !== "-");
      const allNumbers = values.length > 0 && values.every((text) => !Number.isNaN(numberFromText(text)));
      const allDates = values.length > 0 && values.every((text) => dateFromText(text));
      if (allNumbers || ((family === "money" || family === "number") && values.length === 0)) numeric.add(col.key);
      else if (allDates || (family === "date" && values.length === 0)) dates.add(col.key);
    }
    return { numericColumnKeys: numeric, dateColumnKeys: dates };
  }, [columns, data]);
  // Column filters run on the rows we have (the current page when the server
  // pages the list).
  const activeFilters = useMemo(
    () => Object.entries(filtersMap)
      .map(([key, value]) => {
        const col = columns.find((c) => c.key === key);
        if (!col) return null;
        const dateFilter = parseDateFilter(value);
        if (dateFilter) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(dateFilter.a)) return null;
          return { col, match: (row) => dateFilterMatches(dateFilter, dateFromText(columnText(col, row))) };
        }
        const numberFilter = parseNumberFilter(value);
        if (numberFilter) {
          if (numberFilter.a === "" || Number.isNaN(parseFloat(numberFilter.a))) return null;
          return { col, match: (row) => numberFilterMatches(numberFilter, numberFromText(columnText(col, row))) };
        }
        const textFilter = parseTextFilter(value);
        const text = textFilter.text.trim().toLowerCase();
        if (!text) return null;
        if (textFilter.op === "eq") return { col, match: (row) => columnText(col, row).trim().toLowerCase() === text };
        if (textFilter.op === "ne") return { col, match: (row) => columnText(col, row).trim().toLowerCase() !== text };
        return { col, match: (row) => columnText(col, row).toLowerCase().includes(text) };
      })
      .filter(Boolean),
    [filtersMap, columns]
  );
  const filteredData = useMemo(() => {
    if (!activeFilters.length || serverFilters) return data; // server already filtered
    return data.filter((row) => activeFilters.every((filter) => filter.match(row)));
  }, [data, activeFilters, serverFilters]);
  const hiddenByFilters = data.length - filteredData.length;
  const sortedData = useMemo(() => {
    if (serverSorting || !sorts.length) return filteredData; // the server sorted (or no sort): keep the order given
    const keys = sorts
      .map(({ key, dir }) => ({ col: columnByKey.get(key), dir: dir === "desc" ? -1 : 1 }))
      .filter(({ col }) => col);
    const get = (col, row) => {
      const value = col.accessor ? col.accessor(row) : row[col.key];
      return value == null || typeof value === "object" ? columnText(col, row) : value;
    };
    const isEmpty = (value) => value == null || value === "";
    // Read each sort value once per row, then sort; empty values go last.
    return filteredData
      .map((row) => ({ row, values: keys.map(({ col }) => get(col, row)) }))
      .sort((a, b) => {
        for (let i = 0; i < keys.length; i += 1) {
          const va = a.values[i];
          const vb = b.values[i];
          if (isEmpty(va) && isEmpty(vb)) continue;
          if (isEmpty(va)) return 1;
          if (isEmpty(vb)) return -1;
          const order = compareValues(va, vb) * keys[i].dir;
          if (order) return order;
        }
        return 0;
      })
      .map(({ row }) => row);
  }, [filteredData, serverSorting, sorts, columnByKey]);
  const pinnedKeys = layout.pinned;
  const measuredColumns = useMemo(
    () => pinColumns(orderColumns(columns, layout.order), pinnedKeys).map((col) => {
      const chosen = dragWidths[col.key] || layout.widths[col.key];
      return { ...col, width: chosen ? `${chosen}px` : inferColumnWidth(col, data) };
    }),
    [columns, data, dragWidths, layout.widths, layout.order, pinnedKeys]
  );
  // ── Column order: drag a header onto another, or use ↑ ↓ in Columns ──
  const [columnDrag, setColumnDrag] = useState(null); // { key, overKey, side }
  const moveColumn = (key, targetKey, side = "before") => {
    if (!key || key === targetKey) return;
    const current = orderColumns(columns, layout.order).map((col) => col.key);
    const from = current.indexOf(key);
    if (from < 0 || columns.find((col) => col.key === key)?.locked) return;
    current.splice(from, 1);
    let to = current.indexOf(targetKey);
    if (to < 0) return;
    if (side === "after") to += 1;
    current.splice(to, 0, key);
    updateLayout({ order: current });
  };
  const nudgeColumn = (key, delta) => {
    const current = orderColumns(columns, layout.order).filter((col) => !col.locked).map((col) => col.key);
    const index = current.indexOf(key);
    const target = current[index + delta];
    if (index < 0 || !target) return;
    moveColumn(key, target, delta > 0 ? "after" : "before");
  };
  // ── Column visibility state ──
  const [hiddenCols, setHiddenCols] = useState(() => loadHiddenCols(prefsKey, columns));
  const [colsOpen, setColsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [columnQuery, setColumnQuery] = useState("");
  const [localPage, setLocalPage] = useState(1);
  const [localPageSize, setLocalPageSize] = usePersistedState(
    `grid.${prefsKey || "unkeyed"}`, "pageSize", 20, { persist: Boolean(prefsKey) }
  );
  const [pageDraft, setPageDraft] = useState("");
  const [colsPos, setColsPos] = useState(null);
  const [exportPos, setExportPos] = useState(null);
  // Small floating panels: column menu, cell menu, collapsed row actions, View menu.
  const [columnMenu, setColumnMenu] = useState(null);   // { key, top, left }
  const [cellMenu, setCellMenu] = useState(null);       // { key, row, top, left }
  const [actionsMenu, setActionsMenu] = useState(null); // { rowId, row, top, right }
  const [viewMenu, setViewMenu] = useState(null);       // position
  const [viewName, setViewName] = useState("");
  const floatingRef = useRef(null);
  const viewTriggerRef = useRef(null);
  const colsRef = useRef(null);
  const colsTriggerRef = useRef(null);
  const exportRef = useRef(null);
  const exportTriggerRef = useRef(null);
  const cardRef = useRef(null);
  const headerScrollRef = useRef(null);
  const bodyScrollRef = useRef(null);
  const [dynamicHeight, setDynamicHeight] = useState(null);

  useEffect(() => {
    const isInsideFloatingControl = (event) => {
      const target = event.target;
      const path = typeof event.composedPath === "function" ? event.composedPath() : [];
      return [colsRef.current, colsTriggerRef.current, exportRef.current, exportTriggerRef.current]
        .filter(Boolean)
        .some((node) => node.contains(target) || path.includes(node));
    };
    const handler = (e) => {
      if (
        colsRef.current &&
        !isInsideFloatingControl(e) &&
        colsTriggerRef.current &&
        !colsTriggerRef.current.contains(e.target)
      ) setColsOpen(false);
      if (
        exportRef.current &&
        !isInsideFloatingControl(e) &&
        exportTriggerRef.current &&
        !exportTriggerRef.current.contains(e.target)
      ) setExportOpen(false);
    };
    const closeForViewportChange = (event) => {
      if (event?.type === "scroll" && isInsideFloatingControl(event)) return;
      setColsOpen(false);
      setExportOpen(false);
    };
    const onEscape = event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeForViewportChange(event);
    };
    if (colsOpen || exportOpen) {
      document.addEventListener("keydown", onEscape);
      document.addEventListener("mousedown", handler);
      window.addEventListener("resize", closeForViewportChange);
      window.addEventListener("scroll", closeForViewportChange, true);
      return () => {
        document.removeEventListener("keydown", onEscape);
        document.removeEventListener("mousedown", handler);
        window.removeEventListener("resize", closeForViewportChange);
        window.removeEventListener("scroll", closeForViewportChange, true);
      };
    }
  }, [colsOpen, exportOpen]);

  // Close the column / cell / actions / View panels on outside click, Escape or scroll.
  const anyFloatingOpen = Boolean(columnMenu || cellMenu || actionsMenu || viewMenu);
  useEffect(() => {
    if (!anyFloatingOpen) return undefined;
    const closeAll = () => { setColumnMenu(null); setCellMenu(null); setActionsMenu(null); setViewMenu(null); };
    const inside = (event) => {
      const nodes = [floatingRef.current, viewTriggerRef.current].filter(Boolean);
      const path = typeof event.composedPath === "function" ? event.composedPath() : [];
      return nodes.some((node) => node.contains(event.target) || path.includes(node));
    };
    const onDown = (event) => {
      if (inside(event) || event.target?.closest?.("[data-grid-floating-trigger]")) return;
      closeAll();
    };
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeAll();
    };
    const onScroll = (event) => { if (!inside(event)) closeAll(); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", closeAll);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", closeAll);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [anyFloatingOpen]);

  // Column and cell menus open at the pointer or the ⋮ button: keep them on
  // screen, and put the keyboard in them.
  useLayoutEffect(() => {
    const node = floatingRef.current;
    if (!node || !(columnMenu || cellMenu)) return;
    const margin = 8;
    const rect = node.getBoundingClientRect();
    if (rect.right > window.innerWidth - margin) node.style.left = `${Math.max(margin, window.innerWidth - rect.width - margin)}px`;
    if (rect.bottom > window.innerHeight - margin) node.style.top = `${Math.max(margin, window.innerHeight - rect.height - margin)}px`;
    node.querySelector("button:not(:disabled), input, select")?.focus({ preventScroll: true });
  }, [columnMenu, cellMenu]);

  useEffect(() => {
    setPageDraft(pagination ? String(pagination.page) : "");
  }, [pagination]);

  useEffect(() => {
    if (!pagination) setPageDraft(String(localPage));
  }, [pagination, localPage]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    let frame = null;
    const updateHeight = () => {
      const node = cardRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const isSmallScreen = window.matchMedia?.("(max-width: 720px)")?.matches;
      if (isSmallScreen) {
        setDynamicHeight(null);
        return;
      }
      const bottomGap = 14;
      const nextHeight = Math.max(320, Math.floor(window.innerHeight - rect.top - bottomGap));
      setDynamicHeight((current) => (Math.abs((current || 0) - nextHeight) > 2 ? nextHeight : current));
    };
    const scheduleUpdate = () => {
      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(updateHeight);
    };
    scheduleUpdate();
    window.addEventListener("resize", scheduleUpdate);
    window.addEventListener("scroll", scheduleUpdate, true);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener("scroll", scheduleUpdate, true);
    };
  }, [data.length]);

  const visibleColumns = useMemo(
    () => measuredColumns.filter((c) => c.locked || !hiddenCols.has(c.key)),
    [measuredColumns, hiddenCols]
  );
  const [localGroupBy, setLocalGroupBy] = useState("none");
  const [localCollapsedGroups, setLocalCollapsedGroups] = useState([]);
  const groupBy = grouping?.value ?? localGroupBy;
  const customGroupOptions = (grouping?.options || []).filter(({ columnKey }) =>
    visibleColumns.some((column) => column.key === columnKey && column.groupable !== false)
  );
  const columnGroupsByDate = (column) =>
    column.filterType === "date" || getColumnFamily(column) === "date";
  const columnGroups = visibleColumns
    .filter((col) => col.groupable !== false && !col.unique && !col.numeric &&
      (columnGroupsByDate(col) || ["text", "name", "status"].includes(getColumnFamily(col))) &&
      !/^(id|code|sku|barcode)$|(?:Id|ID|Number|Code)$|(?:_id|_number)$/u.test(col.key) &&
      typeof col.label === "string" && col.label.trim())
    .filter((col) => !customGroupOptions.some((option) => option.label === col.label))
    .map((col) => ({ value: `column:${col.key}`, label: col.label, column: col }));
  const groupColumn = columnGroups.find((option) => option.value === groupBy)?.column;
  const columnGroupOptions = columnGroups.filter(({ column, value }) => {
    if (columnGroupsByDate(column)) return true;
    const seen = new Set();
    let repeated = false;
    for (const row of data) {
      const raw = column.accessor ? column.accessor(row) : row[column.key];
      if (raw != null && typeof raw !== "string") return false;
      const text = columnText(column, row).trim();
      if (!text || text === "—" || text === "-") continue;
      if (seen.has(text)) repeated = true;
      seen.add(text);
    }
    return repeated || value === groupBy;
  });
  const groupOptions = [...customGroupOptions.filter((option) => option.value !== "none"), ...columnGroupOptions];
  const groupRows = groupColumn ? (rows) => {
    const groups = new Map();
    const byDate = columnGroupsByDate(groupColumn);
    const dateLabel = byDate ? new Intl.DateTimeFormat(appDateLocale, {
      dateStyle: "medium",
      timeZone: "UTC",
    }) : null;
    for (const row of rows) {
      const text = columnText(groupColumn, row).trim();
      const day = byDate ? dateFromText(text) : "";
      const value = day || (text === "—" || text === "-" ? "" : text);
      const key = JSON.stringify([groupColumn.key, value]);
      if (!groups.has(key)) {
        const date = day ? new Date(`${day}T00:00:00Z`) : null;
        const label = date && Number.isFinite(date.getTime()) ? dateLabel.format(date) : value;
        groups.set(key, { key, label: label || t("aero:blankGroup"), rows: [] });
      }
      groups.get(key).rows.push(row);
    }
    return [...groups.values()];
  } : customGroupOptions.some((option) => option.value === groupBy) ? grouping?.groupRows : undefined;
  const collapsedKeys = groupColumn ? localCollapsedGroups : grouping?.collapsedKeys;
  const collapsedGroupKeys = useMemo(() => new Set(collapsedKeys || []), [collapsedKeys]);
  const groupSummary = groupColumn ? undefined : grouping?.summaryText;
  const toggleGroup = groupColumn ? (key) => setLocalCollapsedGroups((current) =>
    current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
  ) : grouping?.onToggleGroup;
  const visibleColumnKeys = useMemo(
    () => visibleColumns.map(({ key }) => key).sort().join(","),
    [visibleColumns]
  );
  useEffect(() => {
    onVisibleColumnsChange?.(visibleColumnKeys);
  }, [onVisibleColumnsChange, visibleColumnKeys]);
  const filteredColumnOptions = useMemo(() => {
    const needle = columnQuery.trim().toLowerCase();
    if (!needle) return measuredColumns;
    return measuredColumns.filter((column) => {
      const haystack = `${column.label || ""} ${column.key || ""}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [measuredColumns, columnQuery]);
  const inferredActionColumnWidth = useMemo(
    () => inferActionColumnWidth(data, rowActions),
    [data, rowActions]
  );
  const actionsCollapsed = Boolean(actions && !layout.actionsExpanded);
  const resolvedActionColumnWidth = actions
    ? px(actionsCollapsed ? COLLAPSED_ACTIONS_WIDTH : (actionColumnWidth || inferredActionColumnWidth))
    : null;
  const mobileTrailingWidth = visibleColumns.slice(3).reduce(
    (total, col) => total + (parseFloat(col.width) || 160),
    parseFloat(resolvedActionColumnWidth) || 0
  );
  // Fewer than 8 columns: fit the screen (text wraps). Otherwise scroll sideways.
  // The View menu can force either.
  const fitToScreen = layout.scrollMode === "fit" ||
    (layout.scrollMode === "auto" && (autoFit || visibleColumns.length < AUTO_FIT_MAX_COLUMNS));
  const tableLayoutWidth = useMemo(() => {
    if (fitToScreen) return "100%";
    const contentWidth = visibleColumns.reduce((sum, col) => {
      const numericWidth = parseFloat(col.width);
      return sum + (Number.isFinite(numericWidth) ? numericWidth : 160);
    }, actions ? parseFloat(resolvedActionColumnWidth) || 112 : 0);
    const minimumScrollableWidth = Math.max(Math.ceil(contentWidth), 560);
    return `max(100%, ${minimumScrollableWidth}px)`;
  }, [visibleColumns, actions, resolvedActionColumnWidth, fitToScreen]);
  // In fit mode widths become shares of the table so everything stays visible.
  const fitWidths = useMemo(() => {
    if (!fitToScreen) return null;
    const widths = visibleColumns.map((col) => parseFloat(col.width) || 160);
    const actionWidth = actions ? parseFloat(resolvedActionColumnWidth) || 112 : 0;
    const total = widths.reduce((sum, value) => sum + value, actionWidth) || 1;
    return {
      columns: Object.fromEntries(visibleColumns.map((col, index) => [col.key, `${(widths[index] / total * 100).toFixed(3)}%`])),
      actions: `${(actionWidth / total * 100).toFixed(3)}%`,
    };
  }, [fitToScreen, visibleColumns, actions, resolvedActionColumnWidth]);
  const widthFor = (col) => (fitWidths ? fitWidths.columns[col.key] : col.width);
  const actionWidthFor = () => (fitWidths ? fitWidths.actions : resolvedActionColumnWidth);

  // ── Pinned columns stick to the left edge when the table scrolls sideways ──
  const pinnedVisibleKeys = useMemo(() => {
    const pinned = new Set(pinnedKeys);
    return visibleColumns.filter((col) => pinned.has(col.key) && !col.locked).map((col) => col.key);
  }, [visibleColumns, pinnedKeys]);
  const [pinOffsets, setPinOffsets] = useState({});
  // Bumped on window resize: the re-render lets the layout effect measure again.
  const [pinMeasureTick, setPinMeasureTick] = useState(0);
  const pinOffsetsSignature = useRef("{}");
  // Offsets come from the rendered header widths (the user's widths, fit mode
  // shares, or the browser's own layout).
  useLayoutEffect(() => {
    const head = headerScrollRef.current;
    const next = {};
    let left = 0;
    for (const key of pinnedVisibleKeys) {
      const th = head?.querySelector(`th[data-col-key="${typeof CSS !== "undefined" && CSS.escape ? CSS.escape(key) : key}"]`);
      if (!th) break;
      next[key] = left;
      left += th.getBoundingClientRect().width;
    }
    const signature = JSON.stringify(next);
    if (signature !== pinOffsetsSignature.current) {
      pinOffsetsSignature.current = signature;
      setPinOffsets(next);
    }
  }, [pinnedVisibleKeys, visibleColumns, fitWidths, dragWidths, pinMeasureTick]);
  useEffect(() => {
    if (!pinnedVisibleKeys.length) return undefined;
    const remeasure = () => setPinMeasureTick((tick) => tick + 1);
    window.addEventListener("resize", remeasure);
    return () => window.removeEventListener("resize", remeasure);
  }, [pinnedVisibleKeys.length]);
  const lastPinnedKey = pinnedVisibleKeys[pinnedVisibleKeys.length - 1];
  const pinStyleFor = (col) => (Object.prototype.hasOwnProperty.call(pinOffsets, col.key)
    ? { position: "sticky", left: pinOffsets[col.key] }
    : null);
  const pinClassFor = (col) => (Object.prototype.hasOwnProperty.call(pinOffsets, col.key)
    ? `is-pinned${col.key === lastPinnedKey ? " is-pinned-last" : ""}`
    : "");
  const togglePin = (key) => updateLayout((current) => ({
    ...current,
    pinned: current.pinned.includes(key) ? current.pinned.filter((item) => item !== key) : [...current.pinned, key],
  }));

  // A click that ends a column resize or drag lands on the header: ignore it.
  const headerClickSuppressedUntil = useRef(0);
  const suppressHeaderClick = () => { headerClickSuppressedUntil.current = Date.now() + 250; };

  // ── Column resizing: drag the right edge of a header ──
  const startResize = (event, col) => {
    event.preventDefault();
    event.stopPropagation();
    const th = event.currentTarget.closest("th");
    if (!th) return;
    const startX = event.clientX;
    const startWidth = th.getBoundingClientRect().width;
    let latest = Math.round(startWidth);
    const onMove = (moveEvent) => {
      latest = Math.max(MIN_COLUMN_WIDTH, Math.round(startWidth + moveEvent.clientX - startX));
      setDragWidths((current) => ({ ...current, [col.key]: latest }));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      // The click that ends a resize must not sort the column.
      suppressHeaderClick();
      document.body.classList.remove("a-data-grid-resizing");
      setDragWidths({});
      updateLayout((current) => ({ ...current, widths: { ...current.widths, [col.key]: latest } }));
    };
    document.body.classList.add("a-data-grid-resizing");
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };
  const nudgeWidth = (col, delta, th) => {
    const base = layout.widths[col.key] || Math.round(th?.getBoundingClientRect().width || parseFloat(col.width) || 160);
    updateLayout((current) => ({ ...current, widths: { ...current.widths, [col.key]: Math.max(MIN_COLUMN_WIDTH, base + delta) } }));
  };
  const resetWidth = (col) => updateLayout((current) => {
    const widths = { ...current.widths };
    delete widths[col.key];
    return { ...current, widths };
  });
  const writeFilters = (next) => {
    if (controlledFilters) columnFilterState.onChange?.(cleanFilters(next));
    else updateLayout((current) => ({ ...current, filters: next }));
  };
  const setColumnFilter = (key, text) => writeFilters({ ...filtersMap, [key]: text });
  const clearColumnFilters = () => writeFilters({});

  // ── Saved views ──
  const viewsEnabled = Boolean(enableViews && prefsKey);
  // A view keeps columns (hidden, widths, order, pinned), layout, filters and
  // every sorted column.
  const captureView = () => ({
    hidden: Array.from(hiddenCols),
    widths: layout.widths,
    order: layout.order,
    pinned: layout.pinned,
    scrollMode: layout.scrollMode,
    actionsExpanded: layout.actionsExpanded,
    filters: filtersMap,
    sorts,
  });
  const viewSignature = (state) => JSON.stringify({
    hidden: [...(state?.hidden || [])].sort(),
    widths: cleanWidths(state?.widths),
    order: cleanOrder(state?.order),
    pinned: cleanOrder(state?.pinned),
    scrollMode: state?.scrollMode || "auto",
    actionsExpanded: state?.actionsExpanded === true,
    filters: cleanFilters(state?.filters),
    sorts: viewSorts(state),
  });
  const activeView = savedViews.find((view) => view.id === layout.activeViewId) || null;
  const activeViewChanged = Boolean(activeView && viewSignature(activeView.state) !== viewSignature(captureView()));
  const saveViews = (views) => setViewsJson(JSON.stringify(normalizeViews(views)));
  const saveCurrentView = () => {
    const name = viewName.trim().slice(0, 60);
    if (!name) return;
    const existing = savedViews.find((view) => view.name.toLowerCase() === name.toLowerCase());
    const id = existing?.id || `v${Date.now().toString(36)}`;
    const view = { id, name, state: captureView() };
    saveViews(existing ? savedViews.map((item) => (item.id === id ? view : item)) : [...savedViews, view]);
    updateLayout({ activeViewId: id });
    setViewName("");
  };
  const updateActiveView = () => {
    if (!activeView) return;
    saveViews(savedViews.map((view) => (view.id === activeView.id ? { ...view, state: captureView() } : view)));
  };
  const deleteView = (id) => {
    saveViews(savedViews.filter((view) => view.id !== id));
    if (layout.activeViewId === id) updateLayout({ activeViewId: "" });
  };
  const applyView = (view) => {
    const state = view.state || {};
    const hidden = new Set((Array.isArray(state.hidden) ? state.hidden : []).filter((key) => typeof key === "string"));
    setHiddenCols(hidden);
    saveHiddenCols(prefsKey, hidden);
    updateLayout({
      widths: state.widths, order: state.order, pinned: state.pinned, scrollMode: state.scrollMode, actionsExpanded: state.actionsExpanded,
      ...(controlledFilters ? {} : { filters: state.filters }), activeViewId: view.id,
    });
    if (controlledFilters) columnFilterState.onChange?.(cleanFilters(state.filters));
    // Older views without any sort leave the current sort alone.
    const hasSort = Array.isArray(state.sorts) || "localSort" in state || "sort" in state;
    const nextSorts = viewSorts(state);
    if (hasSort && JSON.stringify(nextSorts) !== sortsKey) applySorts(nextSorts);
    setViewMenu(null);
  };

  const toggleColumn = (key, locked) => {
    if (locked) return;
    setHiddenCols((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      saveHiddenCols(prefsKey, next);
      return next;
    });
  };

  const resetColumns = () => {
    const empty = new Set();
    setHiddenCols(empty);
    setColumnQuery("");
    saveHiddenCols(prefsKey, empty);
  };

  const [exporting, setExporting] = useState(false);
  const doExport = async (format) => {
    setExportOpen(false);
    // Export what is shown: column filters and on-screen sort applied. With
    // onExportAll the page fetches every matching row from the server.
    let rows = sortedData;
    if (onExportAll) {
      setExporting(true);
      try {
        rows = await onExportAll();
      } catch {
        setExporting(false);
        return;
      }
      setExporting(false);
    }
    // Grouped: rows in group order. CSV/Excel get a group column first; the
    // PDF gets a heading row per group with its summary.
    const groups = typeof groupRows === "function" ? groupRows(rows) : null;
    if (Array.isArray(groups)) {
      if (format === "pdf") {
        const pdfGroups = groups.map((group) => {
          const summary = groupSummary?.(group);
          return { label: summary ? `${group.label} · ${summary}` : group.label, rows: group.rows };
        });
        utilExportToPDF(pdfGroups.flatMap((group) => group.rows), visibleColumns, exportFileName, exportTitle || "", { groups: pdfGroups });
        return;
      }
      const exportGroupColumn = {
        key: "__groupLabel",
        label: groupColumn?.label || grouping?.exportColumnLabel || t("aero:group"),
        exportValue: (row) => row.__groupLabel,
      };
      const groupedExport = groups.flatMap((group) => group.rows.map((row) => ({ ...row, __groupLabel: group.label })));
      if (format === "xlsx") utilExportToExcel(groupedExport, [exportGroupColumn, ...visibleColumns], exportFileName);
      else utilExportToCSV(groupedExport, [exportGroupColumn, ...visibleColumns], exportFileName);
      return;
    }
    if (format === "xlsx") utilExportToExcel(rows, visibleColumns, exportFileName);
    else if (format === "pdf") utilExportToPDF(rows, visibleColumns, exportFileName, exportTitle || "");
    else utilExportToCSV(rows, visibleColumns, exportFileName);
  };
  const hasExternalPagination = Boolean(pagination);
  const currentPage = hasExternalPagination
    ? Math.max(1, Number(pagination?.page) || 1)
    : localPage;
  const pageSize = hasExternalPagination
    ? Math.max(1, Number(pagination?.pageSize) || 1)
    : localPageSize;
  const totalRows = hasExternalPagination
    ? Math.max(0, Number(pagination?.total) || 0)
    : sortedData.length;
  const totalPages = pagination
    ? (pagination.totalIsExact === false
      ? Math.max(1, currentPage + (pagination.hasMore ? 1 : 0))
      : Math.max(1, Math.ceil(totalRows / pageSize)))
    : 1;
  const localTotalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const effectiveTotalPages = hasExternalPagination ? totalPages : localTotalPages;
  const totalDisplay = pagination?.totalIsExact === false
    ? `${Math.max(0, totalRows - 1).toLocaleString(appDateLocale)}+`
    : totalRows.toLocaleString(appDateLocale);
  const localStartIndex = (currentPage - 1) * pageSize;
  const pagedRows = hasExternalPagination
    ? sortedData
    : sortedData.slice(localStartIndex, localStartIndex + pageSize);
  const renderRows = pagedRows;
  // Sections (grouping prop): the rows on this page, after column filters and sort.
  const groupedPage = typeof groupRows === "function" ? groupRows(renderRows) : null;
  const groupedRows = Array.isArray(groupedPage) ? groupedPage : null;
  const startRow = totalRows === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endRow = renderRows.length ? startRow + renderRows.length - 1 : startRow;
  const isPaging = Boolean(pagination?.isFetching);
  const canGoNext = !isPaging && (hasExternalPagination
    ? (pagination.hasMore === true || currentPage < effectiveTotalPages)
    : currentPage < effectiveTotalPages);
  const canJumpToLast = (!hasExternalPagination || pagination?.totalIsExact !== false) && effectiveTotalPages > 1;
  const changePage = (value) => {
    if (isPaging) return currentPage;
    const parsed = Number.parseInt(String(value), 10);
    if (!Number.isFinite(parsed)) return currentPage;
    const next = Math.max(1, Math.min(effectiveTotalPages, parsed));
    setPageDraft(String(next));
    if (next !== currentPage) {
      if (hasExternalPagination) pagination?.onPageChange?.(next);
      else setLocalPage(next);
      if (bodyScrollRef.current) {
        bodyScrollRef.current.scrollTop = 0;
      }
    }
    return next;
  };
  const goToPage = (value) => {
    const parsed = Number.parseInt(String(value), 10);
    if (!Number.isFinite(parsed)) {
      setPageDraft(String(currentPage));
      return;
    }
    changePage(parsed);
  };
  const pageSizeOptions = useMemo(() => {
    const options = pagination?.pageSizeOptions || DEFAULT_PAGE_SIZE_OPTIONS;
    return Array.from(new Set([...options.map(Number), pageSize]))
      .filter((option) => Number.isFinite(option) && option > 0)
      .sort((a, b) => a - b);
  }, [pagination?.pageSizeOptions, pageSize]);
  const canChangePageSize = !hasExternalPagination || Boolean(pagination?.onPageSizeChange);
  const handlePageSizeChange = (nextSize) => {
    const next = Number(nextSize);
    if (!Number.isFinite(next) || next <= 0) return;
    if (hasExternalPagination) {
      pagination?.onPageSizeChange?.(next);
    } else {
      setLocalPageSize(next);
      setLocalPage(1);
      if (bodyScrollRef.current) bodyScrollRef.current.scrollTop = 0;
    }
  };

  useEffect(() => {
    if (!hasExternalPagination && localPage > effectiveTotalPages) {
      setLocalPage(effectiveTotalPages);
    }
  }, [hasExternalPagination, localPage, effectiveTotalPages]);

  const renderCell = (col, row) => {
    if (col.render) return col.render(row);
    if (col.accessor) return col.accessor(row);
    return row[col.key] ?? "—";
  };

  const cellTooltip = nodeText;

  // Long text: cut at `truncateAt` characters with "…"; the full text shows on
  // hover. Rich cells (links, pills) keep their markup and are clamped instead.
  const renderCellContent = (col, row) => {
    const cell = renderCell(col, row);
    const limit = col.truncate === false ? 0 : Number(truncateAt) || 0;
    if (!limit) return { content: cell, fullText: cellTooltip(cell), truncated: false };
    const fullText = columnText(col, row) || cellTooltip(cell);
    if (fullText.length <= limit) return { content: cell, fullText: cellTooltip(cell), truncated: false };
    const shortText = `${fullText.slice(0, limit).trimEnd()}…`;
    if (typeof cell === "string" || typeof cell === "number") {
      return { content: shortText, fullText, truncated: true };
    }
    if (isValidElement(cell) && typeof cell.props.children === "string" && cell.props.children.length > limit) {
      return { content: cloneElement(cell, undefined, shortText), fullText, truncated: true };
    }
    return { content: <div className="a-data-grid-clamp">{cell}</div>, fullText, truncated: true };
  };

  const headerStyleFor = (col) => ({
    textAlign: col.align || "left",
    width: widthFor(col),
    ...col.headerStyle,
  });
  const cellStyleFor = (col) => ({
    textAlign: col.align || "left",
    width: widthFor(col),
    ...col.cellStyle,
  });

  const syncHeaderScroll = (event) => {
    if (headerScrollRef.current) {
      headerScrollRef.current.scrollLeft = event.currentTarget.scrollLeft;
    }
  };

  const renderColGroup = () => (
    <colgroup>
      {visibleColumns.map((col) => (
        <col key={col.key} style={{
          width: widthFor(col),
          minWidth: fitWidths ? undefined : col.width,
          "--a-grid-mobile-column-width": `${parseFloat(col.width) || 160}px`,
        }} />
      ))}
      {actions && <col className="a-data-grid-action-col" style={{
        width: actionWidthFor(),
        minWidth: fitWidths ? undefined : resolvedActionColumnWidth,
        "--a-grid-mobile-column-width": resolvedActionColumnWidth,
      }} />}
    </colgroup>
  );

  // Header cells: the label, then the sort arrow (and its place when sorted by
  // several columns) and a funnel, both only when in use. On hover / focus a
  // faint sort hint and the ⋮ column-menu button appear over the right edge.
  const columnHasMenu = (col) => canSortColumn(col) ||
    (enableColumnFilters && col.filterable !== false) ||
    !col.locked;
  const openColumnMenu = (key, x, y) => {
    setColumnMenu({
      key,
      top: Math.max(8, y),
      left: Math.max(8, Math.min(x, window.innerWidth - COLUMN_MENU_WIDTH - 8)),
    });
    setCellMenu(null);
    setActionsMenu(null);
    setViewMenu(null);
  };
  const openColumnMenuAt = (key, anchor) => {
    const rect = anchor.getBoundingClientRect();
    openColumnMenu(key, rect.right - COLUMN_MENU_WIDTH, rect.bottom + 4);
  };
  const renderTableHeader = () => (
    <thead>
      <tr>
        {visibleColumns.map((col) => {
          const sortable = canSortColumn(col);
          const sortIndex = sortable ? sortIndexOf(col.key) : -1;
          const sort = sorts[sortIndex];
          const hasMenu = columnHasMenu(col);
          const filtered = enableColumnFilters && activeFilters.some((filter) => filter.col.key === col.key);
          const filterValue = filtered ? describeFilter(filtersMap[col.key]) : "";
          const menuOpen = columnMenu?.key === col.key;
          return (
            <th
              key={col.key}
              data-col-key={col.key}
              className={[
                "a-data-grid-th",
                sortable ? "is-sortable" : "",
                sort ? "is-sorted" : "",
                hasMenu ? "has-menu" : "",
                menuOpen ? "is-menu-open" : "",
                !col.locked ? "is-draggable" : "",
                pinClassFor(col),
                columnDrag?.key === col.key ? "is-dragging" : "",
                columnDrag?.overKey === col.key ? `is-drop-${columnDrag.side}` : "",
              ].filter(Boolean).join(" ")}
              style={{ ...headerStyleFor(col), ...pinStyleFor(col), cursor: sortable ? "pointer" : undefined, userSelect: "none" }}
              draggable={!col.locked}
              onDragStart={col.locked ? undefined : (event) => {
                event.dataTransfer.effectAllowed = "move";
                try { event.dataTransfer.setData("text/plain", col.key); } catch { /* some browsers */ }
                setColumnDrag({ key: col.key, overKey: null, side: "before" });
                setColumnMenu(null);
              }}
              onDragOver={(event) => {
                if (!columnDrag || col.locked) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                const rect = event.currentTarget.getBoundingClientRect();
                const side = event.clientX > rect.left + rect.width / 2 ? "after" : "before";
                if (columnDrag.overKey !== col.key || columnDrag.side !== side) {
                  setColumnDrag((current) => (current ? { ...current, overKey: col.key, side } : current));
                }
              }}
              onDrop={(event) => {
                if (!columnDrag || col.locked) return;
                event.preventDefault();
                moveColumn(columnDrag.key, col.key, columnDrag.side);
                setColumnDrag(null);
                suppressHeaderClick();
              }}
              onDragEnd={() => { setColumnDrag(null); suppressHeaderClick(); }}
              onClick={sortable ? (event) => {
                if (Date.now() < headerClickSuppressedUntil.current) return;
                if (event.target.closest?.(".a-data-grid-th__menu-btn, .a-data-grid-resize")) return;
                toggleSort(col.key, event.shiftKey);
              } : undefined}
              onContextMenu={hasMenu ? (event) => {
                if (event.ctrlKey || event.metaKey) return; // Ctrl keeps the browser's own menu
                event.preventDefault();
                openColumnMenu(col.key, event.clientX, event.clientY);
              } : undefined}
              aria-sort={sortable ? (sort ? (sort.dir === "desc" ? "descending" : "ascending") : "none") : undefined}
              tabIndex={sortable ? 0 : undefined}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (sortable && (event.key === "Enter" || event.key === " ")) {
                  event.preventDefault();
                  toggleSort(col.key, event.shiftKey);
                } else if (hasMenu && (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey))) {
                  event.preventDefault();
                  openColumnMenuAt(col.key, event.currentTarget);
                }
              }}
            >
              <span className="a-data-grid-th__inner">
                <span className="a-data-grid-th__label">{col.label}</span>
                {sort && (
                  <span
                    className="a-data-grid-th__sort"
                    title={sorts.length > 1 ? t("aero:sortPriority", { index: sortIndex + 1 }) : undefined}
                    aria-hidden="true"
                  >
                    {sort.dir === "desc" ? <SortArrow dir="desc" /> : <SortArrow dir="asc" />}
                    {sorts.length > 1 && <span className="a-data-grid-th__sort-badge">{sortIndex + 1}</span>}
                  </span>
                )}
                {filtered && (
                  <span className="a-data-grid-th__filtered" title={`${t("aero:columnFiltered")}: ${filterValue}`}>
                    <FunnelIcon />
                    <span className="sr-only">{`${t("aero:columnFiltered")}: ${filterValue}`}</span>
                  </span>
                )}
              </span>
              {hasMenu && (
                <span className="a-data-grid-th__tools">
                  {sortable && !sort && <span className="a-data-grid-th__hint" aria-hidden="true"><SortHintIcon /></span>}
                  <button
                    type="button"
                    data-grid-floating-trigger=""
                    className="a-data-grid-th__menu-btn"
                    aria-haspopup="dialog"
                    aria-expanded={menuOpen}
                    aria-label={t("aero:columnMenu", { column: col.label })}
                    title={t("aero:columnMenu", { column: col.label })}
                    draggable={false}
                    onDragStart={(event) => { event.preventDefault(); event.stopPropagation(); }}
                    onKeyDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (menuOpen) { setColumnMenu(null); return; }
                      openColumnMenuAt(col.key, event.currentTarget);
                    }}
                  >
                    <KebabIcon />
                  </button>
                </span>
              )}
              <span
                className="a-data-grid-resize"
                role="separator"
                aria-orientation="vertical"
                aria-label={t("aero:resizeColumn", { column: col.label })}
                tabIndex={0}
                onPointerDown={(event) => startResize(event, col)}
                draggable={false}
                onDragStart={(event) => { event.preventDefault(); event.stopPropagation(); }}
                onClick={(event) => event.stopPropagation()}
                onDoubleClick={(event) => { event.stopPropagation(); resetWidth(col); }}
                onKeyDown={(event) => {
                  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                    event.preventDefault();
                    event.stopPropagation();
                    nudgeWidth(col, event.key === "ArrowRight" ? 16 : -16, event.currentTarget.closest("th"));
                  }
                }}
              />
            </th>
          );
        })}
        {actions && (
          <th className="a-table__actions-cell" style={{ width: actionWidthFor(), textAlign: "right" }}>
            <span className="a-data-grid-th__inner a-data-grid-th__inner--actions">
              {!actionsCollapsed && <span className="a-data-grid-th__label">{t("aero:actions")}</span>}
              <button
                type="button"
                className="a-data-grid-actions-toggle"
                aria-pressed={actionsCollapsed}
                aria-label={actionsCollapsed ? t("aero:expandActions") : t("aero:collapseActions")}
                title={actionsCollapsed ? t("aero:expandActions") : t("aero:collapseActions")}
                onClick={() => updateLayout({ actionsExpanded: actionsCollapsed })}
              >
                {actionsCollapsed ? <Ic.ArrowL /> : <Ic.ArrowR />}
              </button>
            </span>
          </th>
        )}
      </tr>
    </thead>
  );

  const hasTableTools = Boolean(headerExtras || groupOptions.length || enableColumns || enableExport || enableViews);
  const hasCustomWidths = Object.keys(layout.widths).length > 0;
  const menuColumn = columnMenu ? columnByKey.get(columnMenu.key) : null;
  const closeColumnMenu = () => setColumnMenu(null);

  // The column's filter, as in the old header filter box: date (on / before /
  // after / between), number (= ≠ > ≥ < ≤ between) or text (contains /
  // equals / does not equal).
  const renderFilterEditor = (col) => {
    const inputId = `grid-filter-${col.key}`;
    const onEnter = (event) => { if (event.key === "Enter") closeColumnMenu(); };
    if (dateColumnKeys.has(col.key)) {
      const current = parseDateFilter(filtersMap[col.key]) || { op: "on", a: "", b: "" };
      const update = (change) => setColumnFilter(col.key, encodeDateFilter({ ...current, ...change }));
      return (
        <div className="a-data-grid-number-filter">
          <select
            className="a-data-grid-filter-input a-data-grid-number-filter__op"
            aria-label={t("aero:filterCondition")}
            value={current.op}
            onChange={(event) => update({ op: event.target.value })}
          >
            {DATE_OPS.map((op) => (
              <option key={op} value={op}>{t(`aero:filterDateOp_${op}`)}</option>
            ))}
          </select>
          <div className="a-data-grid-number-filter__values">
            <input
              id={inputId}
              className="a-data-grid-filter-input"
              type="date"
              aria-label={current.op === "between" ? t("aero:filterFrom") : t("aero:filterValue")}
              value={current.a}
              onChange={(event) => update({ a: event.target.value })}
              onKeyDown={onEnter}
            />
            {current.op === "between" && (
              <input
                className="a-data-grid-filter-input"
                type="date"
                aria-label={t("aero:filterTo")}
                value={current.b}
                min={current.a || undefined}
                onChange={(event) => update({ b: event.target.value })}
                onKeyDown={onEnter}
              />
            )}
          </div>
        </div>
      );
    }
    if (numericColumnKeys.has(col.key)) {
      const current = parseNumberFilter(filtersMap[col.key]) || { op: "eq", a: "", b: "" };
      const update = (change) => setColumnFilter(col.key, encodeNumberFilter({ ...current, ...change }));
      return (
        <div className="a-data-grid-number-filter">
          <select
            className="a-data-grid-filter-input a-data-grid-number-filter__op"
            aria-label={t("aero:filterCondition")}
            value={current.op}
            onChange={(event) => update({ op: event.target.value })}
          >
            {NUMBER_OPS.map((op) => (
              <option key={op} value={op}>{`${NUMBER_OP_SYMBOL[op]}  ${t(`aero:filterOp_${op}`)}`}</option>
            ))}
          </select>
          <div className="a-data-grid-number-filter__values">
            <input
              id={inputId}
              className="a-data-grid-filter-input"
              type="number"
              inputMode="decimal"
              step="any"
              placeholder={current.op === "between" ? t("aero:filterFrom") : t("aero:filterValue")}
              aria-label={current.op === "between" ? t("aero:filterFrom") : t("aero:filterValue")}
              value={current.a}
              onChange={(event) => update({ a: event.target.value })}
              onKeyDown={onEnter}
            />
            {current.op === "between" && (
              <input
                className="a-data-grid-filter-input"
                type="number"
                inputMode="decimal"
                step="any"
                aria-label={t("aero:filterTo")}
                placeholder={t("aero:filterTo")}
                value={current.b}
                onChange={(event) => update({ b: event.target.value })}
                onKeyDown={onEnter}
              />
            )}
          </div>
        </div>
      );
    }
    const stored = filtersMap[col.key];
    const current = parseNumberFilter(stored) || parseDateFilter(stored) ? { op: "contains", text: "" } : parseTextFilter(stored);
    const update = (change) => setColumnFilter(col.key, encodeTextFilter({ ...current, ...change }));
    return (
      <div className="a-data-grid-number-filter">
        <select
          className="a-data-grid-filter-input a-data-grid-number-filter__op"
          aria-label={t("aero:filterCondition")}
          value={current.op}
          onChange={(event) => update({ op: event.target.value })}
        >
          {TEXT_OPS.map((op) => (
            <option key={op} value={op}>{t(`aero:filterTextOp_${op}`)}</option>
          ))}
        </select>
        <input
          id={inputId}
          className="a-data-grid-filter-input"
          type="text"
          placeholder={current.op === "contains" ? t("aero:filterContains") : t("aero:filterValue")}
          aria-label={t("aero:filterValue")}
          value={current.text}
          onChange={(event) => update({ text: event.target.value })}
          onKeyDown={onEnter}
        />
      </div>
    );
  };

  // ── Right-click a cell: filter to / exclude its value ──
  // The value filtered on is the column's raw value (exportValue / accessor);
  // the menu shows the text in the cell.
  const cellFilterActions = (col, row) => {
    if (!enableColumnFilters || col.filterable === false) return [];
    const raw = readColumnText(col, row).trim();
    const shownText = nodeText(renderCell(col, row)).trim() || raw;
    const shown = shownText.length > 40 ? `${shownText.slice(0, 40).trimEnd()}…` : shownText;
    // The server compares its own column with the raw value; on screen the
    // grid can also use the rendered text.
    const value = raw || (serverFilters ? "" : columnText(col, row).trim());
    if (!value) return [];
    if (dateColumnKeys.has(col.key)) {
      const day = dateFromText(value) || dateFromText(shownText);
      return day ? [{ id: "eq", label: t("aero:filterToValue", { value: shown }), filter: encodeDateFilter({ op: "on", a: day, b: "" }) }] : [];
    }
    if (numericColumnKeys.has(col.key)) {
      const number = numberFromText(value);
      if (Number.isNaN(number)) return [];
      const num = (op) => encodeNumberFilter({ op, a: String(number), b: "" });
      return [
        { id: "eq", label: t("aero:filterToValue", { value: shown }), filter: num("eq") },
        { id: "ne", label: t("aero:excludeValue", { value: shown }), filter: num("ne") },
        { id: "gt", label: t("aero:greaterThanValue", { value: shown }), filter: num("gt") },
        { id: "lt", label: t("aero:lessThanValue", { value: shown }), filter: num("lt") },
      ];
    }
    return [
      { id: "eq", label: t("aero:filterToValue", { value: shown }), filter: encodeTextFilter({ op: "eq", text: value }) },
      { id: "ne", label: t("aero:excludeValue", { value: shown }), filter: encodeTextFilter({ op: "ne", text: value }) },
    ];
  };
  const openCellMenu = (event, col, row) => {
    // Ctrl / ⌘ or selected text keep the browser's own menu (copy, inspect…).
    if (event.ctrlKey || event.metaKey) return;
    const selection = typeof window.getSelection === "function" ? window.getSelection() : null;
    if (selection && !selection.isCollapsed && String(selection).trim()) return;
    if (!cellFilterActions(col, row).length) return;
    event.preventDefault();
    setCellMenu({
      key: col.key,
      row,
      top: Math.max(8, event.clientY),
      left: Math.max(8, Math.min(event.clientX, window.innerWidth - CELL_MENU_WIDTH - 8)),
    });
    setColumnMenu(null);
    setActionsMenu(null);
    setViewMenu(null);
  };
  const cellMenuColumn = cellMenu ? columnByKey.get(cellMenu.key) : null;

  const viewButton = enableViews ? (
    <div style={{ position: "relative" }}>
      <button
        ref={viewTriggerRef}
        type="button"
        data-grid-floating-trigger=""
        className={`a-btn a-btn--ghost a-btn--sm a-data-grid-view-btn${activeView ? " has-view" : ""}`}
        aria-expanded={Boolean(viewMenu)}
        onClick={(event) => {
          if (viewMenu) { setViewMenu(null); return; }
          const rect = event.currentTarget.getBoundingClientRect();
          setViewMenu(getFloatingPopoverPosition(rect, 420));
          setColumnMenu(null);
          setCellMenu(null);
          setActionsMenu(null);
          setColsOpen(false);
          setExportOpen(false);
        }}
        title={t("aero:viewMenuTitle")}
      >
        <Ic.Cols /> {activeView ? `${activeView.name}${activeViewChanged ? " *" : ""}` : t("aero:view")}
      </button>
    </div>
  ) : null;

  const portalHost = typeof document === "undefined" ? null : getPortalHost(cardRef.current);
  const floatingPanels = portalHost ? (
    <>
      {columnMenu && menuColumn && createPortal((() => {
        const col = menuColumn;
        const sortable = canSortColumn(col);
        const sortIndex = sortIndexOf(col.key);
        const sort = sorts[sortIndex];
        const filterable = enableColumnFilters && col.filterable !== false;
        const pinned = pinnedKeys.includes(col.key);
        const canHide = enableColumns && !col.locked && visibleColumns.length > 1;
        const run = (action) => () => { action(); closeColumnMenu(); };
        return (
          <div
            ref={floatingRef}
            className="app-popover-surface a-data-grid-popover a-data-grid-floating a-data-grid-menu"
            style={{ position: "fixed", top: columnMenu.top, left: columnMenu.left, width: COLUMN_MENU_WIDTH }}
            role="dialog"
            aria-label={t("aero:columnMenu", { column: col.label })}
          >
            <div className="a-data-grid-menu__title">{col.label}</div>
            {sortable && (
              <div className="a-data-grid-menu__group">
                <button
                  type="button"
                  className={`a-data-grid-menu__item${sort?.dir === "asc" && sorts.length === 1 ? " is-current" : ""}`}
                  onClick={run(() => applySorts([{ key: col.key, dir: "asc" }]))}
                >
                  <SortArrow dir="asc" /> {t("aero:sortAscending")}
                </button>
                <button
                  type="button"
                  className={`a-data-grid-menu__item${sort?.dir === "desc" && sorts.length === 1 ? " is-current" : ""}`}
                  onClick={run(() => applySorts([{ key: col.key, dir: "desc" }]))}
                >
                  <SortArrow dir="desc" /> {t("aero:sortDescending")}
                </button>
                {multiSort && !sort && sorts.length > 0 && sorts.length < MAX_SORTS && (
                  <button
                    type="button"
                    className="a-data-grid-menu__item"
                    onClick={run(() => applySorts([...sorts, { key: col.key, dir: "asc" }]))}
                  >
                    <Ic.Plus /> {t("aero:addNextSort")}
                    <span className="a-data-grid-menu__hint">{t("aero:shiftClick")}</span>
                  </button>
                )}
                {sort && (
                  <button
                    type="button"
                    className="a-data-grid-menu__item"
                    onClick={run(() => applySorts(sorts.filter((item) => item.key !== col.key)))}
                  >
                    <span className="a-data-grid-menu__icon" aria-hidden="true">×</span> {t("aero:clearSort")}
                  </button>
                )}
              </div>
            )}
            {filterable && (
              <div className="a-data-grid-menu__group a-data-grid-menu__filter">
                <label className="a-data-grid-floating__label" htmlFor={`grid-filter-${col.key}`}>
                  {t("aero:filterSection")}
                </label>
                {renderFilterEditor(col)}
                {hasExternalPagination && !serverFilters && <p className="a-data-grid-floating__note">{t("aero:filterPageOnlyNote")}</p>}
                <div className="a-data-grid-floating__actions">
                  <button
                    type="button"
                    className="a-data-grid-link"
                    disabled={!filtersMap[col.key]}
                    onClick={() => setColumnFilter(col.key, "")}
                  >
                    {t("aero:clearFilter")}
                  </button>
                  <button type="button" className="a-btn a-btn--primary a-btn--sm" onClick={closeColumnMenu}>
                    {t("aero:done")}
                  </button>
                </div>
              </div>
            )}
            {!col.locked && (
              <div className="a-data-grid-menu__group">
                <button type="button" className="a-data-grid-menu__item" onClick={run(() => togglePin(col.key))}>
                  <span className="a-data-grid-menu__icon" aria-hidden="true">{pinned ? "⇤" : "⇥"}</span>
                  {pinned ? t("aero:unpinColumn") : t("aero:pinColumn")}
                </button>
                {canHide && (
                  <button type="button" className="a-data-grid-menu__item" onClick={run(() => toggleColumn(col.key, col.locked))}>
                    <span className="a-data-grid-menu__icon" aria-hidden="true">–</span> {t("aero:hideColumn")}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })(), portalHost)}
      {cellMenu && cellMenuColumn && createPortal((() => {
        const col = cellMenuColumn;
        const filteredNow = Boolean(filtersMap[col.key]);
        return (
          <div
            ref={floatingRef}
            className="app-popover-surface a-data-grid-popover a-data-grid-floating a-data-grid-menu"
            style={{ position: "fixed", top: cellMenu.top, left: cellMenu.left, width: CELL_MENU_WIDTH }}
            role="dialog"
            aria-label={t("aero:filterColumn", { column: col.label })}
          >
            <div className="a-data-grid-menu__title">{col.label}</div>
            <div className="a-data-grid-menu__group">
              {cellFilterActions(col, cellMenu.row).map((action) => (
                <button
                  key={action.id}
                  type="button"
                  className="a-data-grid-menu__item"
                  onClick={() => { setColumnFilter(col.key, action.filter); setCellMenu(null); }}
                >
                  <span className="a-data-grid-menu__text">{action.label}</span>
                </button>
              ))}
            </div>
            {filteredNow && (
              <div className="a-data-grid-menu__group">
                <button
                  type="button"
                  className="a-data-grid-menu__item"
                  onClick={() => { setColumnFilter(col.key, ""); setCellMenu(null); }}
                >
                  <span className="a-data-grid-menu__text">{t("aero:clearColumnFilter", { column: col.label })}</span>
                </button>
              </div>
            )}
          </div>
        );
      })(), portalHost)}
      {actionsMenu && createPortal(
        <div
          ref={floatingRef}
          className="app-popover-surface a-data-grid-popover a-data-grid-floating a-data-grid-actions-popover"
          style={{
            position: "fixed",
            right: actionsMenu.right,
            ...(actionsMenu.top != null ? { top: actionsMenu.top } : { bottom: actionsMenu.bottom }),
          }}
          role="group"
          aria-label={t("aero:moreActions")}
          // Close after an action is chosen (the action's own handler still runs).
          onClickCapture={(event) => {
            if (event.target.closest("button, a")) window.setTimeout(() => setActionsMenu(null), 0);
          }}
        >
          <div className="row-actions">{rowActions?.(actionsMenu.row)}</div>
        </div>,
        portalHost
      )}
      {viewMenu && createPortal(
        <div
          ref={floatingRef}
          className="app-popover-surface app-anchored-popover app-anchored-popover--right a-data-grid-popover a-data-grid-floating a-data-grid-view-panel"
          style={{
            position: "fixed",
            ...(viewMenu.top != null ? { top: viewMenu.top } : { bottom: viewMenu.bottom }),
            right: viewMenu.right,
            "--popover-arrow-offset": `${viewMenu.arrowOffset}px`,
          }}
          data-placement={viewMenu.placement}
          role="dialog"
          aria-label={t("aero:viewMenuTitle")}
        >
          <PopoverCaret placement={viewMenu.placement} />
          <fieldset className="a-data-grid-view-panel__section">
            <legend className="a-data-grid-floating__label">{t("aero:viewLayout")}</legend>
            {[
              { value: "auto", label: t("aero:layoutAuto"), hint: t("aero:layoutAutoHint") },
              { value: "fit", label: t("aero:layoutFit"), hint: t("aero:layoutFitHint") },
              { value: "scroll", label: t("aero:layoutScroll"), hint: t("aero:layoutScrollHint") },
            ].map((option) => (
              <label key={option.value} className="a-data-grid-view-panel__option">
                <input
                  type="radio"
                  name={`grid-layout-${gridStateKey}`}
                  checked={layout.scrollMode === option.value}
                  onChange={() => updateLayout({ scrollMode: option.value })}
                />
                <span><strong>{option.label}</strong><small>{option.hint}</small></span>
              </label>
            ))}
          </fieldset>
          {actions && (
            <label className="a-data-grid-view-panel__option a-data-grid-view-panel__section">
              <input
                type="checkbox"
                checked={actionsCollapsed}
                onChange={() => updateLayout({ actionsExpanded: actionsCollapsed })}
              />
              <span><strong>{t("aero:collapseActions")}</strong><small>{t("aero:collapseActionsHint")}</small></span>
            </label>
          )}
          {(hasCustomWidths || layout.order.length > 0 || activeFilters.length > 0) && (
            <div className="a-data-grid-view-panel__section a-data-grid-view-panel__links">
              {layout.order.length > 0 && (
                <button type="button" className="a-data-grid-link" onClick={() => updateLayout({ order: [] })}>{t("aero:resetOrder")}</button>
              )}
              {hasCustomWidths && (
                <button type="button" className="a-data-grid-link" onClick={() => updateLayout({ widths: {} })}>{t("aero:resetWidths")}</button>
              )}
              {activeFilters.length > 0 && (
                <button type="button" className="a-data-grid-link" onClick={clearColumnFilters}>{t("aero:clearColumnFilters")}</button>
              )}
            </div>
          )}
          {viewsEnabled && (
            <div className="a-data-grid-view-panel__section">
              <span className="a-data-grid-floating__label">{t("aero:savedViews")}</span>
              {savedViews.length === 0 ? (
                <p className="a-data-grid-floating__note">{t("aero:noSavedViews")}</p>
              ) : (
                <ul className="a-data-grid-view-list">
                  {savedViews.map((view) => (
                    <li key={view.id} className={view.id === layout.activeViewId ? "is-active" : ""}>
                      <button type="button" className="a-data-grid-view-list__apply" onClick={() => applyView(view)} aria-current={view.id === layout.activeViewId ? "true" : undefined}>
                        {view.name}
                      </button>
                      <button
                        type="button"
                        className="a-data-grid-view-list__delete"
                        aria-label={t("aero:deleteView", { name: view.name })}
                        title={t("aero:deleteView", { name: view.name })}
                        onClick={() => deleteView(view.id)}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {activeView && activeViewChanged && (
                <button type="button" className="a-btn a-btn--secondary a-btn--sm a-data-grid-view-panel__update" onClick={updateActiveView}>
                  {t("aero:updateView", { name: activeView.name })}
                </button>
              )}
              <form
                className="a-data-grid-view-panel__save"
                onSubmit={(event) => { event.preventDefault(); saveCurrentView(); }}
              >
                <input
                  type="text"
                  value={viewName}
                  maxLength={60}
                  onChange={(event) => setViewName(event.target.value)}
                  placeholder={t("aero:viewNamePlaceholder")}
                  aria-label={t("aero:saveViewAs")}
                />
                <button type="submit" className="a-btn a-btn--primary a-btn--sm" disabled={!viewName.trim()}>
                  {t("aero:saveView")}
                </button>
              </form>
            </div>
          )}
        </div>,
        portalHost
      )}
    </>
  ) : null;
  const showPagination = totalRows > 0;
  const showInitialLoading = loading && data.length === 0;
  const showEmptyState = !showInitialLoading && data.length === 0;
  const showBodyLoading = Boolean(bodyLoading && data.length > 0);

  const tableTools = hasTableTools ? (
    <div className="a-data-grid-toolbar__actions">
      {headerExtras}
      {groupOptions.length > 0 && (
        <label className="a-data-grid-group-select">
          {t("aero:groupBy")}
          <select
            className="a-data-grid-footer__page-size-select"
            value={groupOptions.some((option) => option.value === groupBy) ? groupBy : "none"}
            onChange={(event) => {
              setLocalCollapsedGroups([]);
              (grouping?.onChange || setLocalGroupBy)(event.target.value);
            }}
          >
            <option value="none">{t("aero:noGrouping")}</option>
            {groupOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      )}
      {viewButton}
      {enableColumns && (
        <div style={{ position: "relative" }}>
          <Tooltip asChild content={t("aero:showHideColumns")}><button
            ref={colsTriggerRef}
            type="button"
            className="a-btn a-btn--ghost a-btn--sm"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setColsPos(getFloatingPopoverPosition(rect, 370));
              setColsOpen((o) => !o);
              setExportOpen(false);
              setColumnQuery("");
            }}
            title={t("aero:showHideColumns")}
          >
            <Ic.Cols /> {t("aero:columns")}
          </button></Tooltip>
          {colsOpen && colsPos && createPortal(
            <div
              ref={colsRef}
              className="app-popover-surface app-anchored-popover app-anchored-popover--right a-data-grid-popover a-data-grid-popover--columns"
              style={{
                position: "fixed",
                ...(colsPos.top != null ? { top: colsPos.top } : { bottom: colsPos.bottom }),
                right: colsPos.right,
                "--popover-arrow-offset": `${colsPos.arrowOffset}px`,
              }}
              data-placement={colsPos.placement}
            >
              <PopoverCaret placement={colsPos.placement} />
              <AeroSearchablePopover
                title={t("aero:visibleColumns")}
                query={columnQuery}
                onQueryChange={setColumnQuery}
                searchPlaceholder={t("aero:searchColumns")}
                footer={(
                  <button type="button" className="a-searchable-popover__link" onClick={resetColumns}>
                    {t("aero:showAllColumns")}
                  </button>
                )}
              >
                {filteredColumnOptions.length === 0 ? (
                  <div className="a-searchable-popover__empty">{t("aero:noColumnsFound")}</div>
                ) : filteredColumnOptions.map((c) => {
                  const visible = c.locked || !hiddenCols.has(c.key);
                  return (
                    <label
                      key={c.key}
                      className={`a-searchable-popover__option ${visible ? "is-selected" : ""} ${c.locked ? "is-locked" : ""}`}
                    >
                      <input
                        className="a-searchable-popover__checkbox"
                        type="checkbox"
                        checked={visible}
                        disabled={c.locked}
                        onChange={() => toggleColumn(c.key, c.locked)}
                      />
                      <span className="a-searchable-popover__check" aria-hidden="true" />
                      <Tooltip asChild overflowOnly content={c.label}><span className="a-searchable-popover__option-label">{c.label}</span></Tooltip>
                      {c.locked ? <span className="a-searchable-popover__badge">{t("aero:locked")}</span> : (
                        <span className="a-data-grid-move">
                          <button
                            type="button"
                            className="a-data-grid-move__btn"
                            aria-label={t("aero:moveColumnLeft", { column: c.label })}
                            title={t("aero:moveColumnLeft", { column: c.label })}
                            onClick={(event) => { event.preventDefault(); nudgeColumn(c.key, -1); }}
                          >↑</button>
                          <button
                            type="button"
                            className="a-data-grid-move__btn"
                            aria-label={t("aero:moveColumnRight", { column: c.label })}
                            title={t("aero:moveColumnRight", { column: c.label })}
                            onClick={(event) => { event.preventDefault(); nudgeColumn(c.key, 1); }}
                          >↓</button>
                        </span>
                      )}
                    </label>
                  );
                })}
              </AeroSearchablePopover>
            </div>,
            getPortalHost(cardRef.current)
          )}
        </div>
      )}
      {enableExport && (
        <div style={{ position: "relative" }}>
          <Tooltip asChild content={t("aero:export")}><button
            ref={exportTriggerRef}
            type="button"
            className="a-btn a-btn--ghost a-btn--sm"
            disabled={exporting}
            aria-busy={exporting}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setExportPos(getFloatingPopoverPosition(rect, 210));
              setExportOpen((o) => !o);
              setColsOpen(false);
            }}
            title={t("aero:export")}
          >
            <Ic.Download /> {exporting ? t("aero:exporting") : t("aero:export")}
          </button></Tooltip>
          {exportOpen && exportPos && createPortal(
            <div
              ref={exportRef}
              className="app-popover-surface app-anchored-popover app-anchored-popover--right a-data-grid-popover a-data-grid-popover--export"
              style={{
                position: "fixed",
                ...(exportPos.top != null ? { top: exportPos.top } : { bottom: exportPos.bottom }),
                right: exportPos.right,
                "--popover-arrow-offset": `${exportPos.arrowOffset}px`,
              }}
              data-placement={exportPos.placement}
            >
              <PopoverCaret placement={exportPos.placement} />
              {[
                { fmt: "csv", label: t("aero:cSV"), color: "#1F9D55" },
                { fmt: "xlsx", label: t("aero:excel"), color: "#16A34A" },
                { fmt: "pdf", label: t("aero:pDF"), color: "#D6361A" },
              ].map((opt) => (
                <button
                  key={opt.fmt}
                  type="button"
                  onClick={() => doExport(opt.fmt)}
                  style={{
                    width: "100%", textAlign: "left", padding: "9px 10px",
                    borderRadius: 8, background: "transparent", border: "none",
                    cursor: "pointer", fontWeight: 700, color: "var(--ink-800)", fontSize: 13,
                    display: "flex", alignItems: "center", gap: 10,
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "var(--ink-25)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <span
                    style={{
                      width: 22, height: 22, borderRadius: 6,
                      background: opt.color, color: "white",
                      display: "inline-flex", alignItems: "center", justifyContent: "center",
                      fontSize: 9, fontWeight: 800,
                    }}
                  >
                    {opt.label.slice(0, 3).toUpperCase()}
                  </span>
                  {opt.label} <span style={{ fontSize: 11, color: "var(--ink-500)", fontWeight: 600, marginLeft: "auto" }}>{t("aero:visibleCols")}</span>
                </button>
              ))}
              <div style={{ padding: "6px 10px 2px", fontSize: 11, color: "var(--ink-500)", fontWeight: 600, borderTop: "1.5px solid var(--ink-100)", marginTop: 6 }}>
                {onExportAll ? totalRows : sortedData.length} {t("aero:row", { count: Number(onExportAll ? totalRows : sortedData.length) })} · {visibleColumns.length} {t("aero:column", { count: Number(visibleColumns.length) })}
              </div>
            </div>,
            getPortalHost(cardRef.current)
          )}
        </div>
      )}
    </div>
  ) : null;

  return (
    <div
      ref={cardRef}
      className="a-card a-data-grid-card"
      style={dynamicHeight ? { "--a-data-grid-dynamic-height": `${dynamicHeight}px` } : undefined}
    >
      {title && (
        <div className="a-card__head a-data-grid-toolbar">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {typeof title === "string" ? <h2 className="a-card__title">{title}</h2> : title}
          </div>
        </div>
      )}

      {showInitialLoading ? (
        <div className="a-data-grid-state a-data-grid-state--loading">
          {t("aero:loading")}
        </div>
      ) : showEmptyState ? (
        <div className="a-data-grid-state a-data-grid-state--empty">
          <div style={{ fontWeight: 700, marginBottom: 4 }}>{emptyTitle}</div>
          <div style={{ fontSize: 13 }}>{emptyHint}</div>
          {activeFilters.length > 0 && (
            <button type="button" className="a-data-grid-link" style={{ marginTop: 8 }} onClick={clearColumnFilters}>
              {t("aero:clearColumnFilters")}
            </button>
          )}
        </div>
      ) : (
        <div
          className={`a-data-grid-table-shell ${showBodyLoading ? "is-body-loading" : ""} ${fitToScreen ? "is-fit" : "is-scroll"}`}
          style={{
            "--a-grid-mobile-trailing-width": `${mobileTrailingWidth}px`,
            "--a-grid-mobile-leading-count": Math.min(3, visibleColumns.length) || 1,
          }}
        >
          <div className="a-data-grid-header-scroll" ref={headerScrollRef}>
            <table className="a-table a-table--header" style={{ width: tableLayoutWidth, minWidth: tableLayoutWidth }}>
              {renderColGroup()}
              {renderTableHeader()}
            </table>
          </div>
          <div
            className="a-data-grid-scroll"
            ref={bodyScrollRef}
            onScroll={syncHeaderScroll}
            aria-busy={showBodyLoading}
          >
            <table className="a-table a-table--body" style={{ width: tableLayoutWidth, minWidth: tableLayoutWidth }}>
              {renderColGroup()}
              <tbody>
                {renderRows.length === 0 && hiddenByFilters > 0 && (
                  <tr className="a-data-grid-filter-empty">
                    <td colSpan={visibleColumns.length + (actions ? 1 : 0)}>
                      {t("aero:noRowsMatchFilters")}{" "}
                      <button type="button" className="a-data-grid-link" onClick={clearColumnFilters}>{t("aero:clearColumnFilters")}</button>
                    </td>
                  </tr>
                )}
                {(groupedRows
                  ? groupedRows.flatMap((group) => [
                    { group },
                    ...(collapsedGroupKeys.has(group.key) ? [] : group.rows.map((row) => ({ row, groupKey: group.key }))),
                  ])
                  : renderRows.map((row) => ({ row }))
                ).map(({ row, group, groupKey }) => {
                  if (group) {
                    const collapsed = collapsedGroupKeys.has(group.key);
                    const summary = groupSummary?.(group);
                    return (
                      <tr key={`group:${group.key}`} className={`a-data-grid-group-row${group.tone ? ` is-${group.tone}` : ""}`}>
                        <td colSpan={visibleColumns.length + (actions ? 1 : 0)}>
                          <button
                            type="button"
                            className="a-data-grid-group-toggle"
                            aria-expanded={!collapsed}
                            disabled={!toggleGroup}
                            onClick={() => toggleGroup?.(group.key)}
                          >
                            <span className={`a-data-grid-group-chevron${collapsed ? " is-collapsed" : ""}`} aria-hidden="true"><Ic.Down /></span>
                            <span className="a-data-grid-group-label">{group.label}</span>
                            {summary ? <span className="a-data-grid-group-summary">{summary}</span> : null}
                          </button>
                        </td>
                      </tr>
                    );
                  }
                  const baseRowId = rowKey ? rowKey(row) : row.id;
                  // A row can sit in more than one group (e.g. a booking in two rooms).
                  const rowId = groupKey ? `${groupKey}|${baseRowId}` : baseRowId;
                  return (
                  <tr key={rowId} className={isCancelledRow?.(row) ? "is-cancelled" : ""}>
                    {visibleColumns.map((col) => {
                      const { content, fullText, truncated } = renderCellContent(col, row);
                      return <Tooltip asChild overflowOnly={!truncated} key={col.key} content={fullText}><td
                        data-label={col.label}
                        data-col-key={col.key}
                        style={{ ...cellStyleFor(col), ...pinStyleFor(col) }}
                        className={[col.numeric ? "num" : "", truncated ? "is-truncated" : "", pinClassFor(col)].filter(Boolean).join(" ") || undefined}
                        onContextMenu={(event) => openCellMenu(event, col, row)}
                      >
                        {content}
                      </td></Tooltip>;
                    })}
                    {actions && (
                      <td data-label="Actions" className="a-table__actions-cell">
                        {actionsCollapsed ? (
                          <div className="row-actions">
                            <button
                              type="button"
                              data-grid-floating-trigger=""
                              className="icon-btn a-data-grid-more-btn"
                              aria-haspopup="true"
                              aria-expanded={actionsMenu?.rowId === rowId}
                              aria-label={t("aero:moreActions")}
                              title={t("aero:moreActions")}
                              onClick={(event) => {
                                if (actionsMenu?.rowId === rowId) { setActionsMenu(null); return; }
                                const rect = event.currentTarget.getBoundingClientRect();
                                const below = window.innerHeight - rect.bottom > 220;
                                setActionsMenu({
                                  rowId,
                                  row,
                                  right: Math.max(12, window.innerWidth - rect.right),
                                  ...(below ? { top: rect.bottom + 6 } : { bottom: window.innerHeight - rect.top + 6 }),
                                });
                                setColumnMenu(null);
                                setCellMenu(null);
                                setViewMenu(null);
                              }}
                            >
                              <MoreIcon />
                            </button>
                          </div>
                        ) : (
                          <div className="row-actions">{rowActions?.(row)}</div>
                        )}
                      </td>
                    )}
                  </tr>
                  );
                })}
              </tbody>
            </table>
            {showBodyLoading && (
              <div className="a-data-grid-body-loading" role="status" aria-live="polite">
                <span className="a-data-grid-body-loading__pill">
                  <span className="a-data-grid-body-loading__spinner" aria-hidden="true" />
                  {t("aero:loadingPage")}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {floatingPanels}
      {/* The footer always shows how many records there are, even 0. */}
      {(
        <div className="a-pagination a-data-grid-footer">
          {(
            <span className="a-data-grid-footer__meta" role="status" aria-live="polite">
            {showInitialLoading ? t("aero:loading") : showPagination ? (
              <>
                {t("aero:showing")} <strong>{startRow}–{endRow}</strong> {t("aero:of")} <strong>{totalDisplay}</strong>{" "}
                {t("aero:recordsWord", { count: totalRows })}
              </>
            ) : (
              <><strong>0</strong> {t("aero:recordsWord", { count: 0 })}</>
            )}
            {hiddenByFilters > 0 && (
              <span className="a-data-grid-footer__filtered">
                {" · "}{t("aero:rowsHiddenByFilters", { count: hiddenByFilters })}
              </span>
            )}
            </span>
          )}
          {activeFilters.length > 0 && (
            <div className="a-data-grid-chips" role="group" aria-label={t("aero:activeFilters")}>
              {activeFilters.map(({ col }) => {
                const text = `${col.label}: ${describeFilter(filtersMap[col.key])}`;
                return (
                  <span key={col.key} className="a-data-grid-chip">
                    <button
                      type="button"
                      className="a-data-grid-chip__text"
                      title={t("aero:filterColumn", { column: col.label })}
                      data-grid-floating-trigger=""
                      onClick={(event) => {
                        // Open the column's menu to change the filter (when the column is shown).
                        const th = headerScrollRef.current?.querySelector(`th[data-col-key="${typeof CSS !== "undefined" && CSS.escape ? CSS.escape(col.key) : col.key}"]`);
                        const rect = (th || event.currentTarget).getBoundingClientRect();
                        openColumnMenu(col.key, rect.left, th ? rect.bottom + 4 : rect.top - 8);
                      }}
                    >
                      {text}
                    </button>
                    <button
                      type="button"
                      className="a-data-grid-chip__remove"
                      aria-label={t("aero:removeFilter", { filter: text })}
                      title={t("aero:removeFilter", { filter: text })}
                      onClick={() => setColumnFilter(col.key, "")}
                    >
                      ×
                    </button>
                  </span>
                );
              })}
              {activeFilters.length > 1 && (
                <button type="button" className="a-data-grid-link a-data-grid-chips__clear" onClick={clearColumnFilters}>
                  {t("aero:clearAll")}
                </button>
              )}
            </div>
          )}
          {showPagination && (
	            <div className="pages a-compact-pager">
	              <Tooltip asChild content={t("aero:firstPage")}><button
	                type="button"
	                className="pg"
	                disabled={isPaging || currentPage <= 1}
	                onClick={() => changePage(1)}
	                title={t("aero:firstPage")}
	              >
	                1
	              </button></Tooltip>
	              <Tooltip asChild content={t("aero:previousPage")}><button
	                type="button"
	                className="pg"
	                disabled={isPaging || currentPage <= 1}
	                onClick={() => changePage(currentPage - 1)}
	                title={t("aero:previousPage")}
	              >
	                <Ic.ArrowL />
	              </button></Tooltip>
              <form
                className="a-compact-pager__jump"
                onSubmit={(event) => {
                  event.preventDefault();
                  goToPage(pageDraft);
                }}
	              >
	                <span>{t("aero:page")}</span>
	                <input
	                  value={pageDraft}
	                  inputMode="numeric"
	                  aria-label={t("aero:currentPage")}
	                  disabled={isPaging}
	                  onChange={(event) => setPageDraft(event.target.value.replace(/[^\d]/g, ""))}
	                  onBlur={() => goToPage(pageDraft)}
                />
                <Tooltip asChild overflowOnly content={<>
                  {t("aero:of")} {pagination?.totalIsExact === false ? `${effectiveTotalPages}+` : effectiveTotalPages.toLocaleString(appDateLocale)}
                </>}><span className="a-compact-pager__total">
                  {t("aero:of")} {pagination?.totalIsExact === false ? `${effectiveTotalPages}+` : effectiveTotalPages.toLocaleString(appDateLocale)}
                </span></Tooltip>
              </form>
              <Tooltip asChild content={t("aero:nextPage")}><button
                type="button"
                className="pg"
                disabled={!canGoNext}
                onClick={() => changePage(currentPage + 1)}
                title={t("aero:nextPage")}
              >
                <Ic.ArrowR />
              </button></Tooltip>
	              {canJumpToLast && (
	                <Tooltip asChild content={t("aero:lastPage")}><button
	                  type="button"
	                  className="pg a-compact-pager__last"
	                  disabled={isPaging || currentPage >= effectiveTotalPages}
	                  onClick={() => changePage(effectiveTotalPages)}
	                  title={t("aero:lastPage")}
	                >
                  {t("aero:last")}
                </button></Tooltip>
              )}
            </div>
          )}
          {showPagination && (
            <span className="a-data-grid-footer__page-size">
              {t("aero:rows")}{" "}
              <select
                className="a-data-grid-footer__page-size-select"
                aria-label={i18nT("aero:rowsPerPage")}
                value={pageSize}
                disabled={!canChangePageSize}
                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
              >
                {pageSizeOptions.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </span>
          )}
          {hasTableTools && <div className="a-data-grid-footer__tools">{tableTools}</div>}
        </div>
      )}
    </div>
  );
}

// Memoized: skips re-render when props are referentially stable. Callers that
// pass inline `columns`/`rowActions`/render props still re-render as before,
// so this is strictly a no-op-or-better change.
export default memo(AeroDataGrid);
