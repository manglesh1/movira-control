import { isValidElement, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { clippedTooltipText, resolveTooltipContent } from "./tooltipText";

// Coordinate only explicitly rendered Tooltip instances; no document detection.
let activeTooltip = null;

function TooltipBubble({ anchor, content, id, position = "top", className = "", onEnter, onLeave }) {
  const bubbleRef = useRef(null);
  useEffect(() => {
    const node = bubbleRef.current;
    if (!node || !anchor) return;
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      const { width, height } = node.getBoundingClientRect();
      let left = rect.left + (rect.width - width) / 2;
      let top = position === "bottom" ? rect.bottom + 8 : rect.top - height - 8;
      if (position === "left" || position === "right") {
        left = position === "left" ? rect.left - width - 8 : rect.right + 8;
        top = rect.top + (rect.height - height) / 2;
      }
      if (top < 8) top = rect.bottom + 8;
      if (top + height > window.innerHeight - 8) top = rect.top - height - 8;
      node.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
      node.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`;
      node.style.visibility = "visible";
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(node);
    observer.observe(anchor);
    window.addEventListener("resize", place);
    return () => { observer.disconnect(); window.removeEventListener("resize", place); };
  }, [anchor, content, position]);

  useEffect(() => {
    if (!anchor) return;
    const target = anchor.matches("[data-app-tooltip-anchor]")
      ? anchor.querySelector('button:not(:disabled), a[href], [tabindex]') || anchor
      : anchor;
    const previous = target.getAttribute("aria-describedby");
    target.setAttribute("aria-describedby", [previous, id].filter(Boolean).join(" "));
    return () => {
      const remaining = (target.getAttribute("aria-describedby") || "").split(/\s+/).filter(value => value && value !== id).join(" ");
      if (remaining) target.setAttribute("aria-describedby", remaining);
      else target.removeAttribute("aria-describedby");
    };
  }, [anchor, id]);

  return createPortal(<div ref={bubbleRef} id={id} role="tooltip"
    data-position={position} className={`app-tooltip ${className}`.trim()}
    style={{ visibility: "hidden" }} onPointerEnter={onEnter} onPointerLeave={onLeave}>
    {content}
  </div>, document.body);
}

// Preserve the existing API, including rich content and disabled controls.
export default function Tooltip({ children, content, position = "top", delay = 200, className = "", overflowOnly = false, asChild = false }) {
  const [anchor, setAnchor] = useState(null);
  const [clipped, setClipped] = useState(false);
  const [visibleContent, setVisibleContent] = useState(content);
  const anchorRef = useRef(null);
  const timer = useRef(null);
  const id = useId();
  // Only a single React element can provide trigger props and a ref.
  asChild = asChild && isValidElement(children);
  const childProps = asChild ? children.props : {};
  const Trigger = asChild ? children.type : "span";
  useEffect(() => {
    if (!overflowOnly) return;
    const node = anchorRef.current;
    const target = asChild ? node : node?.firstElementChild || node;
    if (!target) return;
    const measure = () => setClipped(Boolean(clippedTooltipText(node)));
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    measure();
    return () => observer.disconnect();
  }, [asChild, content, overflowOnly]);
  const cancel = () => clearTimeout(timer.current);
  const close = () => {
    cancel();
    setAnchor(null);
    if (activeTooltip?.id === id) activeTooltip = null;
  };
  const show = (immediate = false) => {
    cancel();
    const node = anchorRef.current;
    const clippedText = clippedTooltipText(node);
    if (!content || (overflowOnly && !clippedText)) return;
    const open = () => {
      if (!node.isConnected) return;
      if (activeTooltip?.id !== id) activeTooltip?.close();
      activeTooltip = { id, close };
      setVisibleContent(resolveTooltipContent(content, clippedText));
      setAnchor(node);
    };
    if (immediate) open();
    else timer.current = setTimeout(open, delay);
  };
  const leave = () => { cancel(); timer.current = setTimeout(() => setAnchor(null), 120); };
  const ownsEvent = event => event.target.closest?.("[data-app-tooltip-anchor]") === anchorRef.current;
  useEffect(() => () => {
    clearTimeout(timer.current);
    if (activeTooltip?.id === id) activeTooltip = null;
  }, [id]);
  useEffect(() => {
    if (!anchor) return;
    const dismiss = () => { clearTimeout(timer.current); setAnchor(null); };
    const key = event => { if (event.key === "Escape") dismiss(); };
    const outside = event => { if (!anchor.contains(event.target) && !event.target.closest?.('[role="tooltip"]')) dismiss(); };
    const scroll = event => { if (!event.target.closest?.('[role="tooltip"]')) dismiss(); };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("scroll", scroll, true);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [anchor]);
  return <><Trigger {...childProps} ref={node => {
    anchorRef.current = node;
    if (typeof childProps.ref === "function") childProps.ref(node);
    else if (childProps.ref) childProps.ref.current = node;
  }} className={asChild ? childProps.className : "app-tooltip-anchor"} data-app-tooltip-anchor=""
    title={undefined}
    aria-label={childProps["aria-label"] || (asChild && ["button", "a"].includes(Trigger) ? childProps.title : undefined)}
    tabIndex={childProps.tabIndex ?? ((overflowOnly && clipped && Boolean(content)) || (!asChild && children?.props?.disabled) ? 0 : undefined)}
    onPointerEnter={event => { childProps.onPointerEnter?.(event); if (event.pointerType !== "touch" && ownsEvent(event)) show(); }}
    onPointerLeave={event => { childProps.onPointerLeave?.(event); leave(); }}
    onFocus={event => { childProps.onFocus?.(event); if (ownsEvent(event)) show(true); }}
    onBlur={event => { childProps.onBlur?.(event); close(); }}
    onClick={event => { if (event.target.closest('button, a[href], [role="button"]')) close(); childProps.onClick?.(event); }}
    onPointerDown={event => { childProps.onPointerDown?.(event); if (event.pointerType === "touch" && ownsEvent(event)) show(true); }}>
    {asChild ? childProps.children : children}
  </Trigger>
    {anchor && <TooltipBubble anchor={anchor} content={visibleContent} id={id} position={position} className={className} onEnter={cancel} onLeave={leave} />}
  </>;
}
