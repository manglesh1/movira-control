import Ic from "./AeroIcons";

export default function AeroSearchablePopover({
  title,
  query,
  onQueryChange,
  searchPlaceholder = "Search...",
  children,
  footer,
  className = "",
}) {
  return (
    <div className={`a-searchable-popover ${className}`}>
      {title && <div className="a-searchable-popover__title">{title}</div>}
      <label className="a-searchable-popover__search">
        <Ic.Search />
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={searchPlaceholder}
        />
      </label>
      <div
        className="a-searchable-popover__body"
        onWheel={(event) => event.stopPropagation()}
        onTouchMove={(event) => event.stopPropagation()}
      >
        {children}
      </div>
      {footer && <div className="a-searchable-popover__footer">{footer}</div>}
    </div>
  );
}
