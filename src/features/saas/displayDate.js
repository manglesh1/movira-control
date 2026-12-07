// Calendar dates stay literal; actual timestamps use the viewer timezone.
export function formatControlDate(value) {
  if (!value) return "-";
  const text = String(value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-CA", {
    month: "short", day: "numeric", year: "numeric",
    ...(/^\d{4}-\d{2}-\d{2}$/.test(text) ? { timeZone: "UTC" } : {}),
  });
}
