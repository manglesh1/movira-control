export const intervals = {
  Seconds: [1, 5, 10, 15, 20, 30],
  Minutes: [1, 2, 5, 10, 15, 30],
};

export function readSchedule(expression) {
  const value = expression.trim();
  const fields = value.split(/\s+/);
  if ([5, 6].includes(fields.length) && fields.slice(1).every(field => field === "*")) {
    const mode = fields.length === 6 ? "Seconds" : "Minutes";
    const step = /^\*(?:\/(\d+))?$/.exec(fields[0]);
    const every = step && Number(step[1] ?? 1);
    if (intervals[mode].includes(every)) return { mode, every };
  }
  if (fields.length === 5 && fields.slice(2).every(field => field === "*") && /^[0-5]?\d$/.test(fields[0])) {
    const minute = fields[0].padStart(2, "0");
    if (fields[1] === "*") return { mode: "Hourly", minute };
    if (/^([01]?\d|2[0-3])$/.test(fields[1])) return { mode: "Daily", time: fields[1].padStart(2, "0") + ":" + minute };
  }
  return { mode: "Custom" };
}

export function scheduleValue({ mode, every, minute, time, custom }) {
  if (mode === "Custom") return custom.trim();
  if (mode === "Hourly") return Number(minute) + " * * * *";
  if (mode === "Daily") {
    if (!time) return "";
    const [h, m] = time.split(":");
    return Number(m) + " " + Number(h) + " * * *";
  }
  return (every === 1 ? "*" : "*/" + every) + (mode === "Seconds" ? " * * * * *" : " * * * *");
}

export function describeSchedule(value) {
  const { mode, every, minute, time } = readSchedule(value);
  if (mode === "Hourly") return "Every hour at :" + minute;
  if (mode === "Daily") return "Daily at " + time;
  if (mode === "Custom") return value || "Choose a time";
  const unit = mode === "Seconds" ? "second" : "minute";
  return every === 1 ? "Every " + unit : "Every " + every + " " + unit + "s";
}

export function cronShapeValid(value) {
  return [5, 6].includes(value.trim().split(/ +/).length) && value.length <= 120 &&
    /^[A-Za-z0-9*,/ -]+$/.test(value) && !/\d{3,}|\/0+(?!\d)/.test(value);
}
