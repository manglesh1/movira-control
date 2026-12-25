// The grid uses the exported text for date filters and grouping. Keep the
// same local calendar day as the display even in locales with day-first dates.
const pad = value => String(value).padStart(2, "0");
export function dateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const day = [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
  return day + " " + date.toLocaleTimeString();
}
export function frequencyLabel(schedule) {
  if (!schedule) return "—";

  const fields = schedule.trim().split(/\s+/);
  const [minute, hour, day, month, weekday] = fields.slice(-5);
  if (day !== "*" || month !== "*" || weekday !== "*") return schedule;

  if (fields.length === 5 && /^\d+$/.test(minute)) {
    return hour === "*" ? "Hourly" : /^\d+$/.test(hour) ? "Daily" : schedule;
  }
  if (fields.length === 6 ? fields.slice(1).some((field) => field !== "*") : hour !== "*") return schedule;
  const step = /^(?:\*|\*\/(\d+))$/.exec(fields[0]);
  if (!step) return schedule;

  const interval = Number(step[1] || 1);
  const unit = fields.length === 6 ? "second" : "minute";
  return interval === 1 ? "Every " + unit : "Every " + interval + " " + unit + "s";
}

export function jobStatus(job) {
  if (job.running) return "running";
  if (!job.available) return "unavailable";
  if (!job.enabled) return "disabled";
  return job.queued ? "queued" : job.status || "ready";
}

// The history API accepts a "before" cursor, not a numeric offset.
// Only visited pages and the next cursor are reachable.
const HISTORY_SIZE = 50;
export function historyPagination(cursors, rows, isFetching, setCursors) {
  const page = cursors.length;
  const hasMore = rows.length === HISTORY_SIZE;
  return {
    page, pageSize: HISTORY_SIZE, isFetching, hasMore, totalIsExact: !hasMore,
    total: (page - 1) * HISTORY_SIZE + rows.length + Number(hasMore),
    onPageChange: next => {
      if (next < page) setCursors(cursors.slice(0, next));
      else if (hasMore && next === page + 1) setCursors([...cursors, rows.at(-1).id]);
    },
  };
}
