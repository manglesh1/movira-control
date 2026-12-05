import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { t } from "../../../i18n/index.js";

// ── Column preference persistence ─────────────────────────────────
const STORAGE_PREFIX = "aero_datagrid_";

export function loadColumnPrefs(key) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveColumnPrefs(key, prefs) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(prefs));
  } catch {
    // storage full — ignore
  }
}

export function loadPageSize(key) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}_pageSize`);
    return raw ? parseInt(raw, 10) : null;
  } catch {
    return null;
  }
}

export function savePageSize(key, size) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${key}_pageSize`, String(size));
  } catch {
    // ignore
  }
}

// ── Status badge mapping ──────────────────────────────────────────
export const STATUS_BADGE_MAP = {
  status: {
    1: { label: t("common:active"), cls: "badge-active" },
    0: { label: t("common:inactive"), cls: "badge-inactive" },
  },
  bookingStatus: {
    pending: { label: t("common:pending"), cls: "badge-pending" },
    confirmed: { label: t("common:confirmed"), cls: "badge-confirmed" },
    "part-paid": { label: t("common:partPaid"), cls: "badge-part-paid" },
    cancelled: { label: t("common:cancelled"), cls: "badge-cancelled" },
  },
  paymentStatus: {
    unpaid: { label: t("common:unpaid"), cls: "badge-unpaid" },
    "part-paid": { label: t("common:partPaid"), cls: "badge-part-paid" },
    paid: { label: t("common:paid"), cls: "badge-paid" },
  },
};

export function getStatusBadge(key, value) {
  return STATUS_BADGE_MAP[key]?.[value] ?? null;
}

// ── Sorting helpers ───────────────────────────────────────────────
export function sortRows(data, sortBy, sortDirection) {
  if (!sortBy) return data;
  return [...data].sort((a, b) => {
    const aVal = a[sortBy];
    const bVal = b[sortBy];
    // Handle null/undefined
    if (aVal == null && bVal == null) return 0;
    if (aVal == null) return 1;
    if (bVal == null) return -1;
    // Numeric comparison
    if (typeof aVal === "number" && typeof bVal === "number") {
      return sortDirection === "asc" ? aVal - bVal : bVal - aVal;
    }
    // String comparison
    const aStr = String(aVal).toLowerCase();
    const bStr = String(bVal).toLowerCase();
    if (aStr < bStr) return sortDirection === "asc" ? -1 : 1;
    if (aStr > bStr) return sortDirection === "asc" ? 1 : -1;
    return 0;
  });
}

// ── Export helpers ─────────────────────────────────────────────────
function prepareExportData(rows, columns) {
  return rows.map((row) => {
    const obj = {};
    columns.forEach((col) => {
      const raw = row[col.key];
      // Use exportValue if provided, otherwise raw value
      obj[col.label] = col.exportValue ? col.exportValue(row) : raw ?? "";
    });
    return obj;
  });
}

export function exportToCSV(rows, columns, fileName = "export") {
  const data = prepareExportData(rows, columns);
  const ws = XLSX.utils.json_to_sheet(data);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  saveAs(blob, `${fileName}.csv`);
}

export function exportToExcel(rows, columns, fileName = "export") {
  const data = prepareExportData(rows, columns);
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Data");
  // Auto-width columns
  const maxWidths = columns.map((col) => {
    const headerLen = col.label.length;
    const maxDataLen = rows.reduce((max, row) => {
      const val = String(row[col.key] ?? "");
      return Math.max(max, val.length);
    }, 0);
    return { wch: Math.min(Math.max(headerLen, maxDataLen) + 2, 40) };
  });
  ws["!cols"] = maxWidths;
  const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  const blob = new Blob([buf], { type: "application/octet-stream" });
  saveAs(blob, `${fileName}.xlsx`);
}

// options.groups: [{ label, rows }] prints a full-width heading row before
// each group's rows (rows is then ignored).
export function exportToPDF(rows, columns, fileName = "export", title = "", options = {}) {
  const doc = new jsPDF({ orientation: columns.length > 8 ? "landscape" : "portrait" });

  if (title) {
    doc.setFontSize(14);
    doc.text(title, 14, 15);
  }

  const headers = columns.map((col) => col.label);
  const cellsFor = (row) =>
    columns.map((col) => {
      const raw = row[col.key];
      return col.exportValue ? col.exportValue(row) : String(raw ?? "");
    });
  const body = Array.isArray(options.groups)
    ? options.groups.flatMap((group) => [
      [{
        content: String(group.label ?? ""),
        colSpan: Math.max(1, columns.length),
        styles: { fontStyle: "bold", fontSize: 9, fillColor: [229, 231, 240], textColor: [28, 32, 51] },
      }],
      ...(group.rows || []).map(cellsFor),
    ])
    : rows.map(cellsFor);

  autoTable(doc, {
    head: [headers],
    body,
    startY: title ? 22 : 14,
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [99, 102, 241], fontSize: 8, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [245, 247, 250] },
    margin: { left: 10, right: 10 },
  });

  doc.save(`${fileName}.pdf`);
}
