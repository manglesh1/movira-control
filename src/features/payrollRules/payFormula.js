// Timesheet formulas a park types in its timesheet configuration, for example
//   overtime_hours = max(week_hours - 44, 0)
// A small expression language parsed here; nothing is ever run as JavaScript.
// Copy of aeroSportsAdmin services/workforce/payFormula.js (same grammar and
// terms) so the settings preview shows what the server calculates. Change both.
//
// Grammar: numbers, names, + - * / %, parentheses, comparisons
// (> >= < <= == !=), and / or / not (also && || !), cond ? a : b, and the
// functions listed in FUNCTIONS. All values are numbers (hours); a
// comparison gives 1 or 0.

const MAX_EXPRESSION_LENGTH = 500;
const MAX_DEPTH = 40;
const MAX_LINES = 20;
const NAME_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;

// Hours terms the calculation provides for one timesheet week.
const TERMS = {
  week_hours: "Hours recorded in the timesheet week, after unpaid breaks",
  days_worked: "Days in the week with recorded time",
  max_day_hours: "Longest day in the week",
  holiday_hours: "Hours worked on any configured holiday",
  stat_holiday_hours: "Hours worked on statutory holidays",
  premium_holiday_hours: "Holiday hours paid at a premium rate (multiplier above 1)",
  holiday_entitlement_hours: "Holiday hours the employee is entitled to without working (not part of week_hours)",
  overtime_eligible_hours: "Week hours minus hours on a holiday paid at 1.5× or more (Ontario leaves those out of overtime)",
};

// Older names for hours_last_days(28) / days_worked_last_days(28). Formulas
// saved with them keep working; they are not offered in the editor.
const LEGACY_TERMS = { hours_last_4_weeks: 28, days_worked_last_4_weeks: 28 };

// Extra-hours lines "per day" also see these, for the day being calculated.
const DAY_TERMS = {
  day_hours: "Hours recorded on this day",
  is_holiday: "1 on a configured holiday, otherwise 0",
  is_stat_holiday: "1 on a statutory holiday, otherwise 0",
  day_holiday_hours: "Hours worked on a holiday on this day",
  day_stat_holiday_hours: "Hours worked on a statutory holiday on this day",
  day_entitlement_hours: "Holiday hours the employee is entitled to on this day without working",
  stat_eligible: "0 when the employee is marked not eligible for this day's holiday, otherwise 1",
  day_premium_holiday_hours: "Hours worked on this day's holiday that are paid at a premium",
  has_substitute_day: "1 when the employee gets another day off instead of this day's holiday, otherwise 0",
  is_substitute_day: "1 when this day is the employee's day off in place of a statutory holiday, otherwise 0",
  day_rate: "The employee's hourly rate on this day (needs a rate in the employee's pay rates)",
};

// Earning types for extra lines and the payroll export.
const EARNING_TYPES = {
  overtime_premium: "Overtime premium",
  holiday_premium: "Holiday worked premium",
  holiday_pay: "Holiday pay",
  premium: "Other premium",
  other: "Other earning",
};
const LINE_KINDS = ["hours", "amount"];
const MAX_MULTIPLIER = 10;
// Terms and functions that need pay rates: only in extra lines.
const RATE_FUNCTIONS = ["regular_wages_last_days", "vacation_pay_last_days"];
// Look-back functions: the number of days is typed in the formula and must be
// a whole number, so the server knows how far back to read.
const LOOKBACK_FUNCTIONS = ["hours_last_days", "days_worked_last_days", "regular_wages_last_days", "vacation_pay_last_days"];
const LOOKBACK_TERMS = Object.keys(LEGACY_TERMS);
const MAX_LOOKBACK_DAYS = 366;
const MAX_EXTRA_LINES = 20;

const FUNCTIONS = {
  min: { args: [1, 20], help: "min(a, b, …) smallest value" },
  max: { args: [1, 20], help: "max(a, b, …) largest value" },
  round: { args: [1, 2], help: "round(x) or round(x, decimals)" },
  floor: { args: [1, 1], help: "floor(x) round down" },
  ceil: { args: [1, 1], help: "ceil(x) round up" },
  abs: { args: [1, 1], help: "abs(x) value without sign" },
  if: { args: [3, 3], help: "if(condition, then, otherwise)" },
  daily_over: { args: [1, 1], help: "daily_over(h) hours past h on each day, added up" },
  daily_upto: { args: [1, 1], help: "daily_upto(h) hours up to h on each day, added up" },
  hours_last_days: { args: [1, 1], help: "hours_last_days(28) hours recorded in the 28 days before this week" },
  days_worked_last_days: { args: [1, 1], help: "days_worked_last_days(28) days with recorded time in the 28 days before this week" },
  regular_wages_last_days: { args: [1, 1], help: "regular_wages_last_days(28) regular hours × the rate on each of the 28 days before this week (overtime and premiums left out; extra lines only)" },
  vacation_pay_last_days: { args: [1, 1], help: "vacation_pay_last_days(28) vacation pay on those regular wages, using each day's vacation pay % (extra lines only)" },
};

// Outputs the timesheet uses. Other line names are kept as extra results.
const OUTPUTS = ["regular_hours", "overtime_hours", "double_time_hours"];

class FormulaError extends Error {
  constructor(message, code) { super(message); if (code) this.code = code; }
}
const rateMissing = () => new FormulaError("A pay rate is missing for a day this line needs. Add the employee's rate under Pay rates.", "rate_missing");

function tokenize(source) {
  const tokens = [];
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (/\s/.test(ch)) { i += 1; continue; }
    const number = /^(?:\d+(?:\.\d*)?|\.\d+)/.exec(source.slice(i));
    if (number) { tokens.push({ type: "num", value: Number(number[0]), at: i }); i += number[0].length; continue; }
    const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(i));
    if (name) {
      const word = name[0].toLowerCase();
      if (word === "and" || word === "or" || word === "not") tokens.push({ type: "op", value: word === "and" ? "&&" : word === "or" ? "||" : "!", at: i });
      else tokens.push({ type: "name", value: word, at: i });
      i += name[0].length;
      continue;
    }
    const op = /^(?:>=|<=|==|!=|&&|\|\||[-+*/%()<>!?:,])/.exec(source.slice(i));
    if (op) { tokens.push({ type: "op", value: op[0], at: i }); i += op[0].length; continue; }
    throw new FormulaError(`Unexpected "${ch}" at position ${i + 1}.`);
  }
  tokens.push({ type: "end", at: source.length });
  return tokens;
}

// Recursive descent; precedence low → high:
// ternary, or, and, equality, comparison, + -, * / %, unary, call/primary.
function parse(source) {
  if (typeof source !== "string" || !source.trim()) throw new FormulaError("Enter a formula.");
  if (source.length > MAX_EXPRESSION_LENGTH) throw new FormulaError(`Keep formulas under ${MAX_EXPRESSION_LENGTH} characters.`);
  const tokens = tokenize(source);
  let pos = 0;
  let depth = 0;
  const peek = () => tokens[pos];
  const isOp = (value) => peek().type === "op" && peek().value === value;
  const expect = (value) => {
    if (!isOp(value)) throw new FormulaError(`Expected "${value}" at position ${peek().at + 1}.`);
    pos += 1;
  };
  const deeper = (fn) => {
    depth += 1;
    if (depth > MAX_DEPTH) throw new FormulaError("This formula is nested too deeply.");
    try { return fn(); } finally { depth -= 1; }
  };
  const binary = (next, ops) => () => {
    let left = next();
    while (peek().type === "op" && ops.includes(peek().value)) {
      const op = tokens[pos++].value;
      left = { type: "binary", op, left, right: next() };
    }
    return left;
  };
  const primary = () => deeper(() => {
    const token = peek();
    if (token.type === "num") { pos += 1; return { type: "num", value: token.value }; }
    if (token.type === "name") {
      pos += 1;
      if (isOp("(")) {
        pos += 1;
        const args = [];
        if (!isOp(")")) {
          args.push(ternary());
          while (isOp(",")) { pos += 1; args.push(ternary()); }
        }
        expect(")");
        return { type: "call", name: token.value, args, at: token.at };
      }
      return { type: "var", name: token.value, at: token.at };
    }
    if (isOp("(")) { pos += 1; const inner = ternary(); expect(")"); return inner; }
    if (token.type === "end") throw new FormulaError("The formula ends too early.");
    throw new FormulaError(`Unexpected "${token.value}" at position ${token.at + 1}.`);
  });
  const unary = () => deeper(() => {
    if (isOp("-") || isOp("+") || isOp("!")) { const op = tokens[pos++].value; return { type: "unary", op, arg: unary() }; }
    return primary();
  });
  const multiplicative = binary(unary, ["*", "/", "%"]);
  const additive = binary(multiplicative, ["+", "-"]);
  const comparison = binary(additive, [">", ">=", "<", "<="]);
  const equality = binary(comparison, ["==", "!="]);
  const and = binary(equality, ["&&"]);
  const or = binary(and, ["||"]);
  function ternary() {
    return deeper(() => {
      const condition = or();
      if (!isOp("?")) return condition;
      pos += 1;
      const then = ternary();
      expect(":");
      return { type: "ternary", condition, then, otherwise: ternary() };
    });
  }
  const tree = ternary();
  if (peek().type !== "end") throw new FormulaError(`Unexpected "${peek().value}" at position ${peek().at + 1}.`);
  return tree;
}

// Names and calls a parsed formula uses, checked against what is allowed.
function checkNames(tree, known, { rates = false } = {}) {
  const visit = (node) => {
    if (!rates && node.type === "call" && RATE_FUNCTIONS.includes(node.name)) throw new FormulaError(`${node.name}() can only be used in extra lines.`);
    if (node.type === "var" && !known.has(node.name)) throw new FormulaError(`Unknown term "${node.name}".`);
    if (node.type === "call") {
      const fn = FUNCTIONS[node.name];
      if (!fn) throw new FormulaError(`Unknown function "${node.name}".`);
      if (node.args.length < fn.args[0] || node.args.length > fn.args[1]) throw new FormulaError(`${node.name}() takes ${fn.args[0] === fn.args[1] ? fn.args[0] : `${fn.args[0]} to ${fn.args[1]}`} values.`);
      if (LOOKBACK_FUNCTIONS.includes(node.name) && !(node.args[0].type === "num" && Number.isInteger(node.args[0].value) && node.args[0].value >= 1 && node.args[0].value <= MAX_LOOKBACK_DAYS)) {
        throw new FormulaError(`${node.name}() needs a number of days from 1 to ${MAX_LOOKBACK_DAYS}, for example ${node.name}(28).`);
      }
    }
    for (const child of [node.left, node.right, node.arg, node.condition, node.then, node.otherwise, ...(node.args || [])]) if (child) visit(child);
  };
  visit(tree);
}

// scope.lookbackDayHours[0] is the day before the week, [1] the day before that…
function lookbackDayHours(scope, days) {
  return (scope.lookbackDayHours || []).slice(0, Math.max(0, Math.trunc(days))).map((h) => Math.max(0, Number(h) || 0));
}

// Allocate premium hours to the end of the week, matching the earnings rows.
function regularHoursByDay(hours, regularHours) {
  let remaining = Math.max(0, regularHours);
  return hours.map((value) => {
    const regular = Math.min(value, remaining);
    remaining -= regular;
    return regular;
  });
}

function dayWages(hours, rate, percent, needsVacation) {
  if (!hours) return { wages: 0, vacation: 0 };
  if (rate == null || !Number.isFinite(Number(rate))) throw rateMissing();
  const wages = hours * Number(rate);
  if (needsVacation && (percent == null || !Number.isFinite(Number(percent)))) {
    throw new FormulaError("Vacation pay percentage is missing for a day this line needs. Add the employee's vacation pay percentage under Pay rates.", "vacation_percent_missing");
  }
  return { wages, vacation: needsVacation ? wages * Number(percent) / 100 : 0 };
}

function lookbackRegularHours(scope, index) {
  const block = Math.floor(index / 7);
  if (!scope.regularByWeek[block]) {
    const week = lookbackDayHours(scope, (block + 1) * 7).slice(block * 7).reverse();
    const total = week.reduce((sum, hours) => sum + hours, 0);
    const regular = total && scope.set
      ? runFormulaSet({ ...scope.set, extraLines: [] }, { dayHours: week }).outputs.regular_hours
      : total;
    scope.regularByWeek[block] = regularHoursByDay(week, regular).reverse();
  }
  return scope.regularByWeek[block][index % 7] || 0;
}

function daysBefore(scope, days, { hoursOnly = false, needsVacation = false } = {}) {
  const result = [];
  for (let back = 1; back <= Math.trunc(days); back += 1) {
    const index = (scope.dayIndex || 0) - back;
    if (index >= 0) {
      const day = scope.weekDays?.[index] || {};
      result.push(hoursOnly ? { hours: scope.weekHoursByDay?.[index] || 0 }
        : dayWages(scope.weekRegularHours[index] || 0, day.rate, day.vacationPayPercent, needsVacation));
    } else {
      const at = -index - 1;
      result.push(hoursOnly ? { hours: scope.lookbackDayHours?.[at] || 0 }
        : dayWages(lookbackRegularHours(scope, at), scope.lookbackDayRates?.[at], scope.lookbackDayVacation?.[at], needsVacation));
    }
  }
  return result;
}

function lookbackWages(scope, days, needsVacation = false) {
  return lookbackDayHours(scope, Math.trunc(days)).map((_, index) =>
    dayWages(lookbackRegularHours(scope, index), scope.lookbackDayRates?.[index], scope.lookbackDayVacation?.[index], needsVacation));
}

function evaluate(tree, scope) {
  const run = (node) => {
    switch (node.type) {
      case "num": return node.value;
      case "var": { const value = scope.vars[node.name]; if (value === null) throw rateMissing(); return value; }
      case "unary": { const v = run(node.arg); return node.op === "-" ? -v : node.op === "!" ? (v ? 0 : 1) : v; }
      case "ternary": return run(node.condition) ? run(node.then) : run(node.otherwise);
      case "binary": {
        if (node.op === "&&") return run(node.left) && run(node.right) ? 1 : 0;
        if (node.op === "||") return run(node.left) || run(node.right) ? 1 : 0;
        const a = run(node.left), b = run(node.right);
        switch (node.op) {
          case "+": return a + b;
          case "-": return a - b;
          case "*": return a * b;
          case "/": return b === 0 ? 0 : a / b;
          case "%": return b === 0 ? 0 : a % b;
          case ">": return a > b ? 1 : 0;
          case ">=": return a >= b ? 1 : 0;
          case "<": return a < b ? 1 : 0;
          case "<=": return a <= b ? 1 : 0;
          case "==": return Math.abs(a - b) < 1e-9 ? 1 : 0;
          case "!=": return Math.abs(a - b) < 1e-9 ? 0 : 1;
          default: throw new FormulaError(`Unknown operator ${node.op}.`);
        }
      }
      case "call": {
        if (node.name === "if") return run(node.args[0]) ? run(node.args[1]) : run(node.args[2]);
        const args = node.args.map(run);
        switch (node.name) {
          case "min": return Math.min(...args);
          case "max": return Math.max(...args);
          case "round": { const f = 10 ** Math.max(0, Math.min(6, Math.trunc(args[1] || 0))); return Math.round(args[0] * f) / f; }
          case "floor": return Math.floor(args[0]);
          case "ceil": return Math.ceil(args[0]);
          case "abs": return Math.abs(args[0]);
          case "daily_over": return scope.dayHours.reduce((n, h) => n + Math.max(h - args[0], 0), 0);
          case "daily_upto": return scope.dayHours.reduce((n, h) => n + Math.min(h, Math.max(args[0], 0)), 0);
          case "hours_last_days": return lookbackDayHours(scope, args[0]).reduce((n, h) => n + h, 0);
          case "days_worked_last_days": return lookbackDayHours(scope, args[0]).filter((h) => h > 0).length;
          case "regular_wages_last_days": return lookbackWages(scope, args[0]).reduce((n, day) => n + day.wages, 0);
          case "vacation_pay_last_days": return lookbackWages(scope, args[0], true).reduce((n, day) => n + day.vacation, 0);
          default: throw new FormulaError(`Unknown function "${node.name}".`);
        }
      }
      default: throw new FormulaError("Invalid formula.");
    }
  };
  return run(tree);
}

// Check a formula set: valid names, each line parses and uses only built-in
// terms or earlier lines, and the outputs add back up to week_hours on sample
// weeks. Returns a list of messages (empty when valid).
function validateFormulaSet(set) {
  const errors = [];
  if (!set || typeof set !== "object" || Array.isArray(set)) return ["Formula rule sets must be objects."];
  if (typeof set.id !== "string" || !/^[\w-]{1,80}$/.test(set.id)) errors.push("Formula rule sets need an id.");
  if (typeof set.name !== "string" || !set.name.trim() || set.name.length > 80) errors.push("Name each formula rule set (up to 80 characters).");
  const lines = set.lines;
  if (!Array.isArray(lines) || !lines.length || lines.length > MAX_LINES) return [...errors, `Add 1 to ${MAX_LINES} formula lines.`];
  const known = new Set([...Object.keys(TERMS), ...LOOKBACK_TERMS]);
  const label = (index, line) => `${set.name || "Formula"}, line ${index + 1}${line?.name ? ` (${line.name})` : ""}`;
  lines.forEach((line, index) => {
    if (!line || typeof line !== "object") { errors.push(`${label(index)}: invalid line.`); return; }
    if (typeof line.name !== "string" || !NAME_PATTERN.test(line.name)) { errors.push(`${label(index, line)}: names use lowercase letters, numbers and _, starting with a letter.`); return; }
    if (known.has(line.name) || FUNCTIONS[line.name]) { errors.push(`${label(index, line)}: "${line.name}" is already defined.`); return; }
    try { checkNames(parse(line.expression), known); } catch (error) {
      errors.push(`${label(index, line)}: ${error instanceof FormulaError ? error.message : "invalid formula."}`);
    }
    known.add(line.name);
  });
  // Extra hours: labelled lines added to the daily timesheet, per week or per
  // day. They can use the terms and the lines above, never change the split.
  const extras = set.extraLines ?? [];
  const reserved = new Set();
  if (!Array.isArray(extras) || extras.length > MAX_EXTRA_LINES) errors.push(`Add up to ${MAX_EXTRA_LINES} extra-hours lines.`);
  else extras.forEach((line, index) => {
    const where = `${set.name || "Formula"}, extra hours ${index + 1}${line?.name ? ` (${line.name})` : ""}`;
    if (!line || typeof line !== "object") { errors.push(`${where}: invalid line.`); return; }
    if (typeof line.name !== "string" || !NAME_PATTERN.test(line.name)) { errors.push(`${where}: names use lowercase letters, numbers and _, starting with a letter.`); return; }
    if (known.has(line.name) || reserved.has(line.name) || FUNCTIONS[line.name] || DAY_TERMS[line.name]) { errors.push(`${where}: "${line.name}" is already defined.`); return; }
    if (typeof line.label !== "string" || !line.label.trim() || line.label.length > 60) errors.push(`${where}: add a label of up to 60 characters (shown on the timesheet).`);
    if (!["week", "day"].includes(line.per)) errors.push(`${where}: choose per week or per day.`);
    if (line.kind !== undefined && !LINE_KINDS.includes(line.kind)) errors.push(`${where}: choose hours or amount.`);
    if (line.multiplier !== undefined && (line.kind === "amount" || typeof line.multiplier !== "number" || !Number.isFinite(line.multiplier) || line.multiplier <= 0 || line.multiplier > MAX_MULTIPLIER)) {
      errors.push(`${where}: a multiplier is for hours lines, from above 0 to ${MAX_MULTIPLIER}.`);
    }
    if (line.type !== undefined && !EARNING_TYPES[line.type]) errors.push(`${where}: choose an earning type.`);
    const allowed = new Set([...known, ...(line.per === "day" ? Object.keys(DAY_TERMS) : [])]);
    try { checkNames(parse(line.expression), allowed, { rates: true }); } catch (error) {
      errors.push(`${where}: ${error instanceof FormulaError ? error.message : "invalid formula."}`);
    }
    // Only a per-week line has one value later lines can use.
    if (line.per === "week") known.add(line.name);
    else reserved.add(line.name);
  });
  if (errors.length) return errors;
  const names = new Set(lines.map((line) => line.name));
  if (!names.has("regular_hours") || !names.has("overtime_hours")) return [`${set.name}: define regular_hours and overtime_hours (double_time_hours is optional).`];
  for (const sample of SAMPLE_WEEKS.map(withSampleRates)) {
    let result;
    try { result = runFormulaSet(set, sample); } catch (error) {
      return [`${set.name}: ${error instanceof FormulaError ? error.message : "a line can't be calculated"} (check a ${sample.label}).`];
    }
    const bad = result.lines.find((line) => !Number.isFinite(line.hours));
    if (bad) return [`${set.name}: ${bad.name} does not give a number for a ${sample.label}.`];
    if (OUTPUTS.some((name) => (result.outputs[name] ?? 0) < -1e-9)) return [`${set.name}: hours can't be negative (check a ${sample.label}).`];
    const badExtra = result.extraHours.find((item) => !Number.isFinite(item.hours) || item.hours < -1e-9);
    if (badExtra) return [`${set.name}: extra line "${badExtra.label}" must be a number of 0 or more (check a ${sample.label}).`];
    const sum = OUTPUTS.reduce((n, name) => n + (result.outputs[name] ?? 0), 0);
    if (Math.abs(sum - result.terms.week_hours) > 1 / 120) {
      return [`${set.name}: regular_hours + overtime_hours + double_time_hours must equal week_hours. For a ${sample.label} they add up to ${round2(sum)} instead of ${round2(result.terms.week_hours)}.`];
    }
  }
  return [];
}

const round2 = (n) => Math.round(n * 100) / 100;

// Hours per day before a sample week: weeklyHours spread over 5 weekdays,
// newest day first (the day before the week is a Saturday-style day off).
function sampleLookback(weeklyHours, days) {
  return Array.from({ length: days }, (_, index) => (index % 7 < 2 ? 0 : (Number(weeklyHours) || 0) / 5));
}

const SAMPLE_WEEKS = [
  { label: "week with no hours", dayHours: [] },
  { label: "30-hour week", dayHours: [6, 6, 6, 6, 6] },
  { label: "44-hour week", dayHours: [8, 9, 9, 9, 9] },
  { label: "50-hour week with long days", dayHours: [10, 10, 10, 10, 10] },
  { label: "64-hour week with 13-hour days", dayHours: [13, 13, 13, 13, 12] },
  { label: "week with 8 holiday hours", dayHours: [8, 8, 8, 8, 8, 8], holidayHours: 8, statHolidayHours: 8, premiumHolidayHours: 8, holidayEntitlementHours: 0,
    lookback: { dayHours: sampleLookback(40, MAX_LOOKBACK_DAYS) }, days: [{ isHoliday: true, isStatHoliday: true, holidayHours: 8, statHolidayHours: 8, premiumHolidayHours: 8 }] },
  { label: "week with a statutory holiday off", dayHours: [8, 8, 8, 8], lookback: { dayHours: sampleLookback(30, MAX_LOOKBACK_DAYS) },
    days: [{}, {}, {}, {}, { isHoliday: true, isStatHoliday: true, entitlementHours: 8 }] },
  { label: "week with a substitute day off", dayHours: [8, 8, 8, 8, 8], holidayHours: 8, statHolidayHours: 8, lookback: { dayHours: sampleLookback(40, MAX_LOOKBACK_DAYS) },
    days: [{ isHoliday: true, isStatHoliday: true, holidayHours: 8, statHolidayHours: 8, hasSubstituteDay: true }, {}, {}, {}, {}, {}, { isSubstituteDay: true }] },
];

// Sample weeks are checked at $20 an hour and 4% vacation pay on every day.
function withSampleRates(sample) {
  const count = Math.max(sample.dayHours?.length || 0, sample.days?.length || 0);
  const lookbackCount = sample.lookback?.dayHours?.length || 0;
  return { ...sample,
    days: Array.from({ length: count }, (_, index) => ({ rate: 20, vacationPayPercent: 4, ...(sample.days?.[index] || {}) })),
    lookback: { ...(sample.lookback || {}), dayRates: Array(lookbackCount).fill(20), dayVacation: Array(lookbackCount).fill(4) } };
}

// Terms for one week, from timesheet days (minutes) or from sample hours.
function termsFor({ dayHours = [], holidayHours = 0, statHolidayHours = 0, premiumHolidayHours = 0, overtimeExcludedHours, holidayEntitlementHours = 0, lookback = {} }) {
  const worked = dayHours.filter((h) => h > 0);
  const weekHours = dayHours.reduce((n, h) => n + h, 0);
  return {
    week_hours: weekHours,
    overtime_eligible_hours: Math.max(0, weekHours - Math.min(weekHours, Number(overtimeExcludedHours ?? premiumHolidayHours) || 0)),
    days_worked: worked.length,
    max_day_hours: worked.length ? Math.max(...worked) : 0,
    holiday_hours: holidayHours,
    stat_holiday_hours: statHolidayHours,
    premium_holiday_hours: premiumHolidayHours,
    holiday_entitlement_hours: holidayEntitlementHours,
    hours_last_4_weeks: lookbackDayHours({ lookbackDayHours: lookback.dayHours }, LEGACY_TERMS.hours_last_4_weeks).reduce((n, h) => n + h, 0),
    days_worked_last_4_weeks: lookbackDayHours({ lookbackDayHours: lookback.dayHours }, LEGACY_TERMS.days_worked_last_4_weeks).filter((h) => h > 0).length,
  };
}

// input.days[i] describes day i of the week (same order as dayHours):
// { date, isHoliday, isStatHoliday, holidayHours, statHolidayHours,
//   premiumHolidayHours, entitlementHours, statEligible, hasSubstituteDay,
//   isSubstituteDay, rate (null = no rate), vacationPayPercent }.
function dayTermsFor(input, index) {
  const day = input.days?.[index] || {};
  return {
    day_hours: Number(input.dayHours?.[index]) || 0,
    is_holiday: day.isHoliday ? 1 : 0,
    is_stat_holiday: day.isStatHoliday ? 1 : 0,
    day_holiday_hours: Number(day.holidayHours) || 0,
    day_stat_holiday_hours: Number(day.statHolidayHours) || 0,
    day_entitlement_hours: Number(day.entitlementHours) || 0,
    stat_eligible: day.statEligible === false ? 0 : 1,
    day_premium_holiday_hours: Number(day.premiumHolidayHours) || 0,
    has_substitute_day: day.hasSubstituteDay ? 1 : 0,
    is_substitute_day: day.isSubstituteDay ? 1 : 0,
    // null: no rate; a line that reads it can't be calculated.
    day_rate: day.rate === null || day.rate === undefined || !Number.isFinite(Number(day.rate)) ? null : Number(day.rate),
  };
}

// How many days before the week a set reads (0 = none, no extra database read).
function lookbackDays(set) {
  let days = 0;
  const visit = (node) => {
    if (!node) return;
    if (node.type === "var" && LEGACY_TERMS[node.name]) days = Math.max(days, LEGACY_TERMS[node.name]);
    if (node.type === "call" && LOOKBACK_FUNCTIONS.includes(node.name) && node.args[0]?.type === "num") days = Math.max(days, Math.min(MAX_LOOKBACK_DAYS, Math.trunc(node.args[0].value) || 0));
    for (const child of [node.left, node.right, node.arg, node.condition, node.then, node.otherwise, ...(node.args || [])]) visit(child);
  };
  for (const line of [...(set?.lines || []), ...(set?.extraLines || [])]) {
    try { visit(parse(line.expression)); } catch { /* invalid lines are rejected on save */ }
  }
  return days;
}

const usesLookback = (set) => lookbackDays(set) > 0;

// Run each line in order; a line's name is available to later lines.
function runFormulaSet(set, input) {
  const terms = termsFor(input);
  const vars = { ...terms };
  const dayHours = (input.dayHours || []).filter((h) => h > 0);
  const lookbackDayHours = input.lookback?.dayHours || [];
  const warnings = new Set();
  const base = { dayHours, lookbackDayHours, lookbackDayRates: input.lookback?.dayRates || [], lookbackDayVacation: input.lookback?.dayVacation || [], set, warnings, regularByWeek: {} };
  const lines = set.lines.map((line) => {
    const hours = evaluate(parse(line.expression), { ...base, vars });
    vars[line.name] = hours;
    return { name: line.name, expression: line.expression, hours };
  });
  const outputs = Object.fromEntries(OUTPUTS.map((name) => [name, vars[name] ?? 0]));
  // Extra hours: a per-week line once (on the week's last worked day, or its
  // last day), a per-day line for each day of the week; zero results dropped
  // by the caller.
  const extraHours = [];
  const dayCount = Math.max(input.dayHours?.length || 0, input.days?.length || 0);
  const lastWorked = (input.dayHours || []).reduce((last, h, i) => (h > 0 ? i : last), -1);
  for (const line of set.extraLines || []) {
    const tree = parse(line.expression);
    // hours: a number of hours, paid at the day's rate × multiplier.
    // amount: money; "hours" holds the amount for compatibility.
    const kind = line.kind === "amount" ? "amount" : "hours";
    const about = { name: line.name, label: line.label, kind, multiplier: kind === "amount" ? null : (line.multiplier ?? 1), type: line.type || (kind === "amount" ? "other" : "premium") };
    if (line.per === "day") {
      for (let index = 0; index < dayCount; index += 1) {
        const value = evaluate(tree, { ...base, vars: { ...vars, ...dayTermsFor(input, index) } });
        extraHours.push({ ...about, per: "day", dayIndex: index, hours: value });
      }
    } else {
      const value = evaluate(tree, { ...base, vars });
      extraHours.push({ ...about, per: "week", dayIndex: lastWorked >= 0 ? lastWorked : Math.max(0, dayCount - 1), hours: value });
      vars[line.name] = value;
    }
  }
  return { terms, lines, outputs, extraHours, warnings: [...warnings] };
}

// Every hour of the split is paid once at the day's rate; premiums are extra
// lines with a multiplier (overtime at 1.5× = the hours + 0.5× premium).
const OVERTIME_PREMIUM = { name: "overtime_premium", label: "Overtime premium (0.5×)", per: "week", kind: "hours", multiplier: 0.5, type: "overtime_premium", required: true,
  expression: "overtime_hours", description: "Overtime hours again at half the rate, so overtime is paid at 1.5 times the regular rate in total." };
const DOUBLE_TIME_PREMIUM = { name: "double_time_premium", label: "Double time premium (1×)", per: "week", kind: "hours", multiplier: 1, type: "overtime_premium", required: true,
  expression: "double_time_hours", description: "Double-time hours again at the full rate, so they are paid at 2 times the regular rate in total." };

// Ontario (Employment Standards Act): overtime after 44 hours, not counting
// holiday hours paid at a premium; public holiday pay = (regular wages +
// vacation pay on them in the 4 weeks before the holiday's week) / 20;
// working the holiday gives premium pay or a substitute day.
const ONTARIO_LINES = [
  { name: "overtime_hours", expression: "max(overtime_eligible_hours - 44, 0)" },
  { name: "regular_hours", expression: "week_hours - overtime_hours" },
];
const ONTARIO_EXTRA_LINES = [
  OVERTIME_PREMIUM,
  { name: "holiday_worked_premium", label: "Public holiday worked premium (0.5×)", per: "day", kind: "hours", multiplier: 0.5, type: "holiday_premium", required: false,
    expression: "day_premium_holiday_hours * (1 - has_substitute_day)",
    description: "Hours worked on a public holiday paid at a premium, again at half the rate (1.5 times in total). Not paid when the employee gets a substitute day instead." },
  { name: "stat_holiday_pay", label: "Public holiday pay", per: "day", kind: "amount", type: "holiday_pay", required: true,
    expression: "if(is_stat_holiday * stat_eligible * (1 - has_substitute_day) + is_substitute_day, (regular_wages_last_days(28) + vacation_pay_last_days(28)) / 20, 0)",
    description: "On the holiday, or on the substitute day when the employee works it: regular wages plus vacation pay in the 4 weeks before the week, divided by 20." },
];

// Starting points per jurisdiction. Parks confirm them against current rules.
const PRESETS = [
  { id: "on", name: "Ontario: weekly overtime after 44 hours, public holiday pay", lines: ONTARIO_LINES, extraLines: ONTARIO_EXTRA_LINES },
  { id: "qc", name: "Québec: weekly overtime after 40 hours", lines: [
    { name: "overtime_hours", expression: "max(week_hours - 40, 0)" },
    { name: "regular_hours", expression: "week_hours - overtime_hours" },
  ], extraLines: [OVERTIME_PREMIUM] },
  { id: "bc", name: "British Columbia: daily 8 / 12 hours, weekly 40", lines: [
    { name: "double_time_hours", expression: "daily_over(12)" },
    { name: "daily_overtime", expression: "daily_over(8) - daily_over(12)" },
    { name: "weekly_overtime", expression: "max(daily_upto(8) - 40, 0)" },
    { name: "overtime_hours", expression: "daily_overtime + weekly_overtime" },
    { name: "regular_hours", expression: "week_hours - overtime_hours - double_time_hours" },
  ], extraLines: [OVERTIME_PREMIUM, DOUBLE_TIME_PREMIUM] },
  { id: "ab", name: "Alberta: daily 8 or weekly 44, whichever is more", lines: [
    { name: "overtime_hours", expression: "max(daily_over(8), week_hours - 44, 0)" },
    { name: "regular_hours", expression: "week_hours - overtime_hours" },
  ], extraLines: [OVERTIME_PREMIUM] },
  { id: "federal", name: "Federal: daily 8 or weekly 40, whichever is more", lines: [
    { name: "overtime_hours", expression: "max(daily_over(8), week_hours - 40, 0)" },
    { name: "regular_hours", expression: "week_hours - overtime_hours" },
  ], extraLines: [OVERTIME_PREMIUM] },
];

export {
  FormulaError, TERMS, DAY_TERMS, EARNING_TYPES, LINE_KINDS, MAX_MULTIPLIER, RATE_FUNCTIONS, LOOKBACK_TERMS, LOOKBACK_FUNCTIONS, MAX_LOOKBACK_DAYS, FUNCTIONS, OUTPUTS, PRESETS, MAX_LINES, MAX_EXTRA_LINES, MAX_EXPRESSION_LENGTH,
  tokenize, parse, checkNames, evaluate, validateFormulaSet, runFormulaSet, termsFor, dayTermsFor, usesLookback, lookbackDays, sampleLookback,
};
