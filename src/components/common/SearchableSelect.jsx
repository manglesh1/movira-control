import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FaCheck, FaChevronDown, FaSearch } from "react-icons/fa";

export default function SearchableSelect({
  value = "",
  options = [],
  onChange,
  "aria-label": ariaLabel,
  placeholder = "Select option",
  searchPlaceholder = "Search...",
  emptyText = "No options found.",
  disabled = false,
  className = "",
  buttonClassName = "",
  menuClassName = "",
  menuMinWidth,
  onSearchChange,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [menuStyle, setMenuStyle] = useState({});
  const triggerRef = useRef(null);
  const rootRef = useRef(null);
  const menuRef = useRef(null);
  const searchRef = useRef(null);

  const normalizedOptions = useMemo(
    () =>
      options.map((option) =>
        typeof option === "string"
          ? { value: option, label: option }
          : { ...option, value: String(option.value ?? "") }
      ),
    [options]
  );

  const selected = normalizedOptions.find((option) => String(option.value) === String(value));
  const filteredOptions = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return normalizedOptions;
    return normalizedOptions.filter((option) => {
      const haystack = `${option.label || ""} ${option.description || ""} ${option.searchText || ""} ${option.value || ""}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [normalizedOptions, query]);

  useEffect(() => {
    onSearchChange?.(query);
  }, [onSearchChange, query]);

  useEffect(() => {
    if (!open) return undefined;
    const updateMenuPosition = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const minWidth = Number(menuMinWidth) || 0;
      const viewportPadding = 12;
      const desiredWidth = Math.max(rect.width, minWidth);
      const width = Math.min(desiredWidth, window.innerWidth - viewportPadding * 2);
      const left = Math.min(Math.max(rect.left, viewportPadding), window.innerWidth - width - viewportPadding);
      const below = window.innerHeight - rect.bottom - 18;
      const above = rect.top - 18;
      const flip = below < 280 && above > below;
      setMenuStyle({
        left,
        top: flip ? undefined : rect.bottom + 6,
        bottom: flip ? window.innerHeight - rect.top + 6 : undefined,
        width,
        maxHeight: Math.min(360, Math.max(96, flip ? above : below)),
      });
    };
    const onPointerDown = (event) => {
      if (rootRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
    };
    updateMenuPosition();
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    const timer = window.setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 0);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [menuMinWidth, open]);

  const choose = (option) => {
    if (disabled || option.disabled) return;
    triggerRef.current?.focus({ preventScroll: true });
    onChange?.(option.value, option);
    setOpen(false);
    setQuery("");
  };

  const navigate = event => {
    const inSearch = event.target === searchRef.current;
    if (event.key === "Tab") {
      setOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End", "Enter"].includes(event.key)) return;
    if (inSearch && ["Home", "End"].includes(event.key)) return;
    if (!inSearch && event.key === "Enter") return;
    event.preventDefault();
    const items = Array.from(menuRef.current.querySelectorAll('[role="option"]:enabled'));
    if (event.key === "Enter") {
      if (items.length === 1) items[0].click();
      return;
    }
    if (!items.length) return;
    const i = items.indexOf(event.target);
    if (event.key === "ArrowUp" && i === 0) return searchRef.current.focus();
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 :
      event.key === "ArrowDown" ? Math.min(i + 1, items.length - 1) : (inSearch ? items.length - 1 : i - 1);
    items[next]?.focus({ preventScroll: true });
    items[next]?.scrollIntoView({ block: "nearest" });
  };

  const menu =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            onKeyDown={navigate}
            style={menuStyle}
            className={`fixed z-[11000] overflow-hidden rounded-lg border border-[var(--stroke-soft)] bg-[var(--surface-panel-strong)] shadow-[var(--shadow-soft)] ${menuClassName}`}
          >
            <div className="border-b border-[var(--stroke-soft)] bg-[var(--surface-muted)] p-1.5">
              <div className="relative">
                <FaSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[var(--text-muted)]" />
                <input
                  ref={searchRef}
                  aria-label={searchPlaceholder}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={searchPlaceholder}
                  className="h-9 w-full rounded-md border border-[var(--input-border)] bg-[var(--input-bg)] px-9 text-sm font-bold text-[var(--text-strong)] shadow-[0_1px_0_rgba(23,21,18,0.06)] outline-none placeholder:text-[var(--input-placeholder)] focus:border-[var(--brand-primary)] focus:ring-3 focus:ring-[var(--brand-primary-soft)]"
                />
              </div>
            </div>
            <div className="overflow-y-auto p-1.5" style={{ maxHeight: menuStyle.maxHeight ? menuStyle.maxHeight - 54 : 288 }} role="listbox" aria-label={ariaLabel || placeholder}>
              {filteredOptions.map((option) => {
                const active = String(option.value) === String(value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={option.disabled}
                    onClick={() => choose(option)}
                    className={`disabled:opacity-50 disabled:cursor-not-allowed flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)] ${
                      active ? "bg-[var(--brand-primary-soft)] text-[var(--brand-primary-deep)]" : "text-[var(--text-base)] hover:bg-[var(--surface-muted)]"
                    }`}
                    role="option"
                    title={option.label}
                    tabIndex={-1}
                    aria-selected={active}
                  >
                    <span className="grid h-4 w-4 shrink-0 place-items-center">
                      {active ? <FaCheck className="text-xs" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block whitespace-normal break-words font-semibold leading-5">{option.label}</span>
                      {option.description ? (
                        <span className="block truncate text-xs font-semibold leading-4 text-[var(--text-muted)]">
                          {option.description}
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-5 text-center text-sm font-bold text-[var(--text-muted)]">{emptyText}</div>
              ) : null}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        ref={triggerRef}
        title={selected?.label || placeholder}
        onKeyDown={event => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setQuery("");
            setOpen(true);
          }
        }}
        onClick={() => { setQuery(""); setOpen(current => !current); }}
        className={`flex min-h-9 w-full items-center justify-between gap-3 rounded-lg border-2 border-[var(--input-border)] bg-[var(--input-bg)] px-3 py-1.5 text-left text-sm font-bold text-[var(--text-strong)] shadow-[0_2px_0_rgba(23,21,18,0.08)] transition hover:border-[var(--brand-primary-border)] focus:border-[var(--stroke-strong)] focus:outline-none focus:ring-4 focus:ring-[var(--brand-primary-soft)] disabled:pointer-events-none disabled:opacity-50 ${buttonClassName}`}
        aria-label={ariaLabel ? `${ariaLabel}: ${selected?.label || placeholder}` : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={`min-w-0 flex-1 truncate ${selected ? "text-[var(--text-strong)]" : "text-[var(--input-placeholder)]"}`}>
          {selected?.label || placeholder}
        </span>
        <FaChevronDown className={`shrink-0 text-xs text-[var(--text-muted)] transition ${open ? "rotate-180" : ""}`} />
      </button>
      {menu}
    </div>
  );
}
