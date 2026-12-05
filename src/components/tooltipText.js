// Inspect only an explicitly rendered Tooltip's trigger, never the whole page.
export function clippedTooltipText(trigger) {
  if (!trigger) return "";
  for (const element of [trigger, ...trigger.querySelectorAll("*")]) {
    if (element.closest("[data-app-tooltip-anchor]") !== trigger) continue;
    if (!element.clientWidth || !element.clientHeight) continue;
    const style = getComputedStyle(element);
    const clipped = (style.textOverflow === "ellipsis" && element.scrollWidth > element.clientWidth + 1) ||
      (Number.parseInt(style.webkitLineClamp, 10) > 0 && element.scrollHeight > element.clientHeight + 1);
    if (clipped && element.textContent.trim()) return element.textContent.trim();
  }
  return "";
}

export function resolveTooltipContent(content, clippedText) {
  if (!clippedText) return content;
  // A deliberately shortened preview must not replace the supplied original.
  if (typeof content === "string" && /(?:…|\.\.\.)$/.test(clippedText) && content.length > clippedText.length) return content;
  return clippedText;
}
