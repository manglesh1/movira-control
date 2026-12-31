import { createElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "react-redux";
import {
  FiArrowUp,
  FiCheckSquare,
  FiChevronRight,
  FiCloud,
  FiDownload,
  FiEye,
  FiFile,
  FiFileText,
  FiFolder,
  FiHardDrive,
  FiRefreshCw,
  FiSearch,
  FiSquare,
  FiX,
} from "react-icons/fi";
import PageLayout from "../../layouts/PageLayout";
import AeroDataGrid from "../../components/aero/AeroDataGrid";
import "../../components/aero/controlGridLayout.css";
import {
  pullFile,
  fileExplorerApi,
  useGetExplorerSourcesQuery,
  useLazyGetExplorerListingQuery,
  useLazyGetExplorerTailQuery,
} from "../../features/fileExplorer/fileExplorerApi";

const TEXT_FILE = /\.(log|txt|json|jsonl|ndjson|csv|tsv|xml|yml|yaml|md|out|err|sql|html?|js|cjs|mjs|ts|conf|ini|env\.example)$/i;
const TAIL_SIZES = [16 * 1024, 64 * 1024, 256 * 1024, 1024 * 1024];
const canSaveToFolder = typeof window !== "undefined" && typeof window.showSaveFilePicker === "function";

function formatBytes(value) {
  if (value === null || value === undefined) return "—";
  if (value < 1024) return `${value} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let size = value / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[unit]}`;
}

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function errorText(error) {
  return error?.data?.message || error?.message || "Something went wrong.";
}

const panel = {
  background: "var(--surface-panel)",
  border: "1px solid var(--stroke-soft)",
  boxShadow: "var(--shadow-header)",
};

const buttonClass =
  "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--stroke-soft)] bg-[var(--surface-panel)] px-2.5 py-1 text-xs font-black text-[var(--text-base)] transition hover:border-[var(--brand-primary-border)] hover:bg-[var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-50";
const primaryClass =
  "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-3 py-1 text-xs font-black text-white shadow-[0_2px_0_var(--brand-primary-deep)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50";

function SourceList({ sources, activeId, onSelect }) {
  const groups = useMemo(() => {
    const map = new Map();
    for (const source of sources) {
      if (!map.has(source.group)) map.set(source.group, []);
      map.get(source.group).push(source);
    }
    return [...map.entries()];
  }, [sources]);

  return (
    <nav aria-label="File sources" className="space-y-3">
      {groups.map(([group, items]) => (
        <div key={group}>
          <p className="section-kicker mb-1 px-1">{group}</p>
          <ul className="space-y-1">
            {items.map((source) => {
              const active = source.id === activeId;
              return (
                <li key={source.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(source.id)}
                    title={source.description}
                    className={`flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                      active
                        ? "bg-[var(--brand-primary)] text-white"
                        : "text-[var(--text-base)] hover:bg-[var(--surface-muted)]"
                    }`}
                  >
                    {createElement(source.type === "s3" ? FiCloud : FiHardDrive, { className: "mt-0.5 shrink-0" })}
                    <span className="min-w-0">
                      <span className="block truncate font-black">{source.label}</span>
                      <span className={`block truncate text-[10px] ${active ? "text-white/80" : "text-[var(--text-muted)]"}`}>
                        {source.available ? source.description : "Not found on this server"}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Breadcrumbs({ source, path, onNavigate }) {
  const parts = path ? path.split("/") : [];
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1 text-xs font-bold">
      <button type="button" className="text-[var(--brand-primary)] hover:underline" onClick={() => onNavigate("")}>
        {source?.label || "Root"}
      </button>
      {parts.map((part, index) => (
        <span key={`${part}-${index}`} className="flex items-center gap-1">
          <FiChevronRight className="opacity-40" />
          <button
            type="button"
            className="max-w-[220px] truncate text-[var(--brand-primary)] hover:underline"
            onClick={() => onNavigate(parts.slice(0, index + 1).join("/"))}
          >
            {part}
          </button>
        </span>
      ))}
    </div>
  );
}

function TailViewer({ source, file, onClose, onDownload }) {
  const [bytes, setBytes] = useState(TAIL_SIZES[1]);
  const [follow, setFollow] = useState(false);
  const [filter, setFilter] = useState("");
  const [loadTail, tail] = useLazyGetExplorerTailQuery();
  const scroller = useRef(null);

  const refresh = useCallback(() => {
    loadTail({ source, path: file.path, bytes }, false);
  }, [loadTail, source, file.path, bytes]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    if (!follow) return undefined;
    const timer = setInterval(refresh, 5000);
    return () => clearInterval(timer);
  }, [follow, refresh]);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [tail.data]);

  const text = tail.data?.text || "";
  const lines = useMemo(() => {
    const all = text.split("\n");
    if (tail.data?.offset > 0) all.shift(); // first line is usually partial
    if (!filter.trim()) return all;
    const needle = filter.toLowerCase();
    return all.filter((line) => line.toLowerCase().includes(needle));
  }, [text, filter, tail.data?.offset]);

  return (
    <div className="fixed inset-0 z-[60] flex items-stretch justify-end bg-black/40" role="dialog" aria-modal="true" aria-label={`Preview ${file.name}`}>
      <section className="flex h-full w-full max-w-5xl flex-col bg-[var(--surface-app)] shadow-2xl">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--stroke-soft)] p-3" style={panel}>
          <div className="min-w-0">
            <p className="section-kicker">Preview — end of file</p>
            <h2 className="truncate text-base font-black">{file.name}</h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              {tail.data ? `Showing last ${formatBytes(tail.data.size - tail.data.offset)} of ${formatBytes(tail.data.size)}` : "Loading…"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <FiSearch className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs opacity-50" />
              <input
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder="Filter lines"
                className="min-h-8 w-40 rounded-lg border border-[var(--stroke-soft)] bg-[var(--surface-panel)] pl-7 pr-2 text-xs"
              />
            </label>
            <select
              value={bytes}
              onChange={(event) => setBytes(Number(event.target.value))}
              className="min-h-8 rounded-lg border border-[var(--stroke-soft)] bg-[var(--surface-panel)] px-2 text-xs font-bold"
              aria-label="Preview size"
            >
              {TAIL_SIZES.map((size) => <option key={size} value={size}>Last {formatBytes(size)}</option>)}
            </select>
            <label className="flex items-center gap-1 text-xs font-bold">
              <input type="checkbox" checked={follow} onChange={(event) => setFollow(event.target.checked)} />
              Follow
            </label>
            <button type="button" className={buttonClass} onClick={refresh} disabled={tail.isFetching}>
              <FiRefreshCw className={tail.isFetching ? "animate-spin" : ""} /> Refresh
            </button>
            <button type="button" className={primaryClass} onClick={() => onDownload(file)}>
              <FiDownload /> Download full file
            </button>
            <button type="button" className={buttonClass} onClick={onClose} aria-label="Close preview">
              <FiX />
            </button>
          </div>
        </header>
        {tail.isError ? (
          <p role="alert" className="p-4 text-sm font-bold text-red-600">{errorText(tail.error)}</p>
        ) : (
          <pre
            ref={scroller}
            className="m-0 flex-1 overflow-auto whitespace-pre-wrap break-all bg-stone-950 p-3 font-mono text-[11px] leading-relaxed text-stone-100"
          >
            {lines.join("\n")}
          </pre>
        )}
      </section>
    </div>
  );
}

export default function FileExplorer() {
  const store = useStore();
  const sources = useGetExplorerSourcesQuery();
  const [sourceId, setSourceId] = useState("");
  const [inspect, scan] = fileExplorerApi.useInspectImagesMutation();
  const [path, setPath] = useState("");
  const [entries, setEntries] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [truncated, setTruncated] = useState(false);
  const [search, setSearch] = useState("");
  const [modifiedFrom, setModifiedFrom] = useState("");
  const [modifiedTo, setModifiedTo] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [preview, setPreview] = useState(null);
  const [transfers, setTransfers] = useState([]);
  const [askWhere, setAskWhere] = useState(false);
  const [loadListing, listing] = useLazyGetExplorerListingQuery();

  const sourceList = useMemo(() => sources.data || [], [sources.data]);
  const source = sourceList.find((item) => item.id === sourceId);

  useEffect(() => {
    if (!sourceId && sourceList.length) {
      setSourceId((sourceList.find((item) => item.available) || sourceList[0]).id);
    }
  }, [sourceId, sourceList]);

  const listingVersion = useRef(0);
  const currentScan = scan.originalArgs?.source === sourceId &&
    scan.originalArgs?.keys?.length === selected.size &&
    scan.originalArgs.keys.every(key => selected.has(key));

  const open = useCallback(async (nextPath, nextCursor) => {
    if (!sourceId) return;
    const version = ++listingVersion.current;
    const result = await loadListing({ source: sourceId, path: nextPath, cursor: nextCursor || undefined }, false);
    if (version !== listingVersion.current || !result.data) return;
    setEntries((current) => (nextCursor ? [...current, ...result.data.entries] : result.data.entries));
    setCursor(result.data.nextCursor);
    setTruncated(result.data.truncated && !result.data.nextCursor);
    if (!nextCursor) {
      setPath(result.data.path);
      setSelected(new Set());
    }
  }, [loadListing, sourceId]);

  useEffect(() => {
    setEntries([]);
    setPath("");
    setSearch("");
    if (sourceId) open("");
  }, [sourceId, open]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (needle && !entry.name.toLowerCase().includes(needle)) return false;
      if (!modifiedFrom && !modifiedTo) return true;
      // Keep folders navigable while narrowing the files in the listing.
      if (entry.kind === "folder") return true;
      const date = entry.modifiedAt ? new Date(entry.modifiedAt) : null;
      if (!date || !Number.isFinite(date.getTime())) return false;
      const day = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0"),
      ].join("-");
      return (!modifiedFrom || day >= modifiedFrom) && (!modifiedTo || day <= modifiedTo);
    });
  }, [entries, search, modifiedFrom, modifiedTo]);
  const visibleFiles = visible.filter((entry) => entry.kind === "file");
  const allSelected = visibleFiles.length > 0 && visibleFiles.every((entry) => selected.has(entry.path));

  function toggle(entryPath) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(entryPath)) next.delete(entryPath);
      else next.add(entryPath);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(visibleFiles.map((entry) => entry.path)));
  }

  const updateTransfer = (id, patch) =>
    setTransfers((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  async function download(file) {
    const id = `${sourceId}:${file.path}:${Date.now()}`;
    setTransfers((current) => [
      { id, name: file.name, size: file.size, received: 0, status: "downloading" },
      ...current.slice(0, 19),
    ]);
    try {
      const result = await pullFile({
        source: sourceId,
        path: file.path,
        name: file.name,
        store,
        askWhereToSave: askWhere,
        onProgress: ({ received, size }) => updateTransfer(id, { received, size: size ?? file.size }),
      });
      updateTransfer(id, { status: "done", received: result.bytes, savedTo: result.savedTo });
    } catch (error) {
      if (error?.name === "AbortError") {
        updateTransfer(id, { status: "cancelled" });
      } else {
        updateTransfer(id, { status: "failed", error: errorText(error) });
      }
    }
  }

  async function downloadSelected() {
    const files = entries.filter((entry) => entry.kind === "file" && selected.has(entry.path));
    for (const file of files) {
      // Sequential so the browser doesn't block a burst of downloads.
      await download(file);
    }
  }

  const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";

  const columns = [
    {
      key: "selected", label: "Select", locked: true, width: 48, disableSort: true,
      filterable: false, groupable: false,
      render: (entry) => entry.kind === "file" && (
        <input type="checkbox" aria-label={`Select ${entry.name}`}
          checked={selected.has(entry.path)} onChange={() => toggle(entry.path)} />
      ),
    },
    {
      key: "name", label: "Name", minWidth: 260, groupable: false,
      render: (entry) => entry.kind === "folder" ? (
        <button type="button" className="flex max-w-full items-center gap-2 font-bold hover:underline" onClick={() => open(entry.path)}>
          <FiFolder className="shrink-0 text-amber-500" />
          <span className="truncate">{entry.name}</span>
        </button>
      ) : (
        <span className="flex min-w-0 items-center gap-2 font-semibold">
          {createElement(TEXT_FILE.test(entry.name) ? FiFileText : FiFile, { className: "shrink-0 opacity-60" })}
          <span className="truncate">{entry.name}</span>
        </span>
      ),
    },
    { key: "size", label: "Size", width: 100, numeric: true, align: "right", render: (entry) => formatBytes(entry.size) },
    { key: "modifiedAt", label: "Modified", width: 180, filterType: "date", render: (entry) => formatDate(entry.modifiedAt) },
  ];

  const rowActions = (entry) => entry.kind === "file" && (
    <>
      {TEXT_FILE.test(entry.name) && (
        <button type="button" className={buttonClass} onClick={() => setPreview(entry)}><FiEye /> View</button>
      )}
      <button type="button" className={buttonClass} onClick={() => download(entry)}><FiDownload /> Pull</button>
    </>
  );

  return (
    <div className="space-y-3">
      <PageLayout
        heading="File Explorer"
        sectionKicker="Platform tools"
        topButton={
          <div className="flex flex-wrap items-center gap-2">
            {canSaveToFolder && (
              <label className="flex items-center gap-1 text-xs font-bold" title="Choose where each file is saved and stream it straight to disk">
                <input type="checkbox" checked={askWhere} onChange={(event) => setAskWhere(event.target.checked)} />
                Ask where to save
              </label>
            )}
            <button type="button" className={buttonClass} onClick={() => { sources.refetch(); open(path); }}>
              <FiRefreshCw className={listing.isFetching ? "animate-spin" : ""} /> Refresh
            </button>
          </div>
        }
      >
        <div className="grid gap-3 lg:grid-cols-[260px_minmax(0,1fr)]">
          {(path === "uploads" || path.startsWith("ai-generated/")) && source?.type === "s3" && (
            <section className="col-span-full rounded-lg p-3 text-sm" style={panel}>
              <button type="button" className={buttonClass}
                disabled={!selected.size || selected.size > 25 || scan.isLoading}
                onClick={() => inspect({source:sourceId,keys:[...selected]})}>
                {scan.isLoading ? "Checking references..." : "Check image references"}
              </button>
              <span className="ml-3">Select up to 25 images. This checks all locations in this database.</span>
              {currentScan && scan.error && <p role="alert">{scan.error.data?.message || "Check incomplete"}</p>}
              {currentScan && scan.data?.map(item =>
                <p key={item.key} className="mt-2" title={item.key}>{item.key.split("/").pop().slice(0,12)} · {item.references.length ?
                  "Protected · " + item.references.join(", ") : "No database references found"}</p>)}
            </section>
          )}
          <aside className="rounded-lg p-2" style={panel}>
            {sources.isLoading && <p className="p-2 text-xs">Loading sources…</p>}
            {sources.isError && <p role="alert" className="p-2 text-xs font-bold text-red-600">{errorText(sources.error)}</p>}
            {sourceList.length > 0 && <SourceList sources={sourceList} activeId={sourceId} onSelect={setSourceId} />}
            <p className="mt-3 border-t border-[var(--stroke-soft)] px-1 pt-2 text-[10px] leading-snug text-[var(--text-muted)]">
              Read-only. Add folders with <code>FILE_EXPLORER_DIRS</code> and buckets with <code>FILE_EXPLORER_S3_BUCKETS</code> in the API environment.
            </p>
          </aside>

          <section className="min-w-0 rounded-lg" style={panel}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--stroke-soft)] p-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <button type="button" className={buttonClass} disabled={!path} onClick={() => open(parent)} aria-label="Up one folder">
                  <FiArrowUp />
                </button>
                <Breadcrumbs source={source} path={path} onNavigate={(next) => open(next)} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="relative">
                  <FiSearch className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs opacity-50" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Filter this folder"
                    className="min-h-8 w-48 rounded-lg border border-[var(--stroke-soft)] bg-[var(--surface-app)] pl-7 pr-2 text-xs"
                  />
                </label>
                <fieldset className="flex flex-wrap items-center gap-2">
                  <legend className="sr-only">Modified date</legend>
                  <label className="flex items-center gap-1 text-xs font-semibold">
                    Modified from
                    <input type="date" value={modifiedFrom} max={modifiedTo || undefined}
                      onChange={(event) => setModifiedFrom(event.target.value)} className={buttonClass} />
                  </label>
                  <label className="flex items-center gap-1 text-xs font-semibold">
                    to
                    <input type="date" aria-label="Modified through" value={modifiedTo} min={modifiedFrom || undefined}
                      onChange={(event) => setModifiedTo(event.target.value)} className={buttonClass} />
                  </label>
                </fieldset>
                <button type="button" className={primaryClass} disabled={!selected.size} onClick={downloadSelected}>
                  <FiDownload /> Download {selected.size ? `${selected.size} file${selected.size === 1 ? "" : "s"}` : "selected"}
                </button>
              </div>
            </div>

            {listing.isError && (
              <p role="alert" className="p-3 text-sm font-bold text-red-600">{errorText(listing.error)}</p>
            )}

            <AeroDataGrid
              key={JSON.stringify([sourceId, path, search, modifiedFrom, modifiedTo])}
              columns={columns}
              data={visible}
              rowKey={(entry) => entry.path}
              actions
              rowActions={rowActions}
              loading={listing.isFetching}
              bodyLoading={listing.isFetching}
              emptyTitle={search || modifiedFrom || modifiedTo ? "No matches in this folder." : "This folder is empty."}
              emptyHint=""
              prefsKey="control-file-explorer"
              enableExport={false}
              enableColumnFilters={false}
              headerExtras={
                <button type="button" className={buttonClass} onClick={toggleAll}
                  disabled={!visibleFiles.length} aria-pressed={allSelected}>
                  {allSelected ? <FiCheckSquare /> : <FiSquare />}
                  {allSelected ? "Clear selection" : "Select all filtered files"}
                </button>
              }
            />

            {(cursor || truncated) && (
              <div className="flex items-center justify-center gap-2 border-t border-[var(--stroke-soft)] p-2 text-xs">
                {cursor ? (
                  <button type="button" className={buttonClass} disabled={listing.isFetching} onClick={() => open(path, cursor)}>
                    Load more
                  </button>
                ) : (
                  <span className="text-[var(--text-muted)]">Only the first 2,000 entries are shown.</span>
                )}
              </div>
            )}
          </section>
        </div>

        {transfers.length > 0 && (
          <section className="mt-3 rounded-lg p-2.5" style={panel} aria-label="Downloads">
            <div className="mb-1 flex items-center justify-between">
              <p className="section-kicker">Downloads</p>
              <button type="button" className="text-xs font-bold text-[var(--brand-primary)] hover:underline" onClick={() => setTransfers((current) => current.filter((item) => item.status === "downloading"))}>
                Clear finished
              </button>
            </div>
            <ul className="space-y-1.5">
              {transfers.map((item) => {
                const percent = item.size ? Math.min(100, Math.round((item.received / item.size) * 100)) : null;
                return (
                  <li key={item.id} className="text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-bold">{item.name}</span>
                      <span className={`shrink-0 font-bold ${item.status === "failed" ? "text-red-600" : "text-[var(--text-muted)]"}`}>
                        {item.status === "downloading" && `${formatBytes(item.received)}${item.size ? ` / ${formatBytes(item.size)}` : ""}`}
                        {item.status === "done" && `Saved ${formatBytes(item.received)}`}
                        {item.status === "cancelled" && "Cancelled"}
                        {item.status === "failed" && item.error}
                      </span>
                    </div>
                    {item.status === "downloading" && (
                      <div className="mt-1 h-1 overflow-hidden rounded bg-[var(--surface-muted)]">
                        <div className="h-full bg-[var(--brand-primary)] transition-all" style={{ width: `${percent ?? 50}%` }} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </PageLayout>

      {preview && (
        <TailViewer source={sourceId} file={preview} onClose={() => setPreview(null)} onDownload={download} />
      )}
    </div>
  );
}
