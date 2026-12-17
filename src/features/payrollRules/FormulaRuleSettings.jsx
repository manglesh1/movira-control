import { useId, useMemo, useState } from "react";
import { FiArrowDown, FiArrowUp, FiEdit3, FiGrid, FiPlus, FiTrash2 } from "react-icons/fi";
import FormulaBlocks from "./FormulaBlocks";
import { DAY_TERMS, EARNING_TYPES, FUNCTIONS, LOOKBACK_TERMS, MAX_EXTRA_LINES, MAX_LINES, MAX_LOOKBACK_DAYS, MAX_MULTIPLIER, OUTPUTS, TERMS, checkNames, parse, runFormulaSet, sampleLookback, validateFormulaSet } from "./payFormula.js";

// Editor for a set of overtime rules: plain-language summary, lines of
// `name = formula` and extra lines (hours × the day's rate × a multiplier, or
// an amount; with an earning type, a description and whether the law
// requires them), checked as you type, with a sample-week preview. The server runs the same checks on save
// (aeroSportsAdmin services/workforce/payFormula.js).

const parseHours = (text) => String(text || "").split(/[\s,;]+/).filter(Boolean).map(Number).filter((n) => Number.isFinite(n) && n >= 0 && n <= 24);
const hours = (n) => (Number.isFinite(n) ? `${Math.round(n * 100) / 100} h` : "—");
const dollars = (n) => (Number.isFinite(n) ? `$${(Math.round(n * 100) / 100).toFixed(2)}` : "—");
// The sample week is paid at $20 an hour with 4% vacation pay.
const SAMPLE_RATE = 20;
const SAMPLE_VACATION = 4;

function lineError(lines, index) {
  const line = lines[index];
  const known = new Set([...Object.keys(TERMS), ...LOOKBACK_TERMS, ...lines.slice(0, index).map((item) => item.name)]);
  if (!/^[a-z][a-z0-9_]{0,39}$/.test(line.name || "")) return "Name: lowercase letters, numbers and _, starting with a letter.";
  if (TERMS[line.name] || FUNCTIONS[line.name]) return `"${line.name}" is a built-in name.`;
  if (lines.slice(0, index).some((item) => item.name === line.name)) return `"${line.name}" is already used above.`;
  try { checkNames(parse(line.expression), known); return ""; } catch (error) { return error.message; }
}

function extraError(set, index) {
  const extras = set.extraLines || [];
  const line = extras[index];
  const above = [...Object.keys(TERMS), ...LOOKBACK_TERMS, ...(set.lines || []).map((item) => item.name), ...extras.slice(0, index).filter((item) => item.per === "week").map((item) => item.name)];
  if (!/^[a-z][a-z0-9_]{0,39}$/.test(line.name || "")) return "Name: lowercase letters, numbers and _, starting with a letter.";
  if (TERMS[line.name] || FUNCTIONS[line.name] || DAY_TERMS[line.name] || (set.lines || []).some((item) => item.name === line.name) || extras.slice(0, index).some((item) => item.name === line.name)) return `"${line.name}" is already used.`;
  if (!String(line.label || "").trim()) return "Add a label; it is shown on the timesheet.";
  if (line.kind !== "amount" && line.multiplier !== undefined && !(Number(line.multiplier) > 0 && Number(line.multiplier) <= MAX_MULTIPLIER)) return `Multiplier: above 0, up to ${MAX_MULTIPLIER}.`;
  try { checkNames(parse(line.expression), new Set([...above, ...(line.per === "day" ? Object.keys(DAY_TERMS) : [])]), { rates: true }); return ""; } catch (error) { return error.message; }
}


export default function FormulaRuleSettings({ set, onChange, onDelete }) {
  const id = useId();
  const [sampleDays, setSampleDays] = useState("10, 10, 10, 10, 10");
  const [statDay, setStatDay] = useState(true);
  // Blocks by default; typing only when the user chooses it (remembered here).
  const [mode, setModeState] = useState(() => (typeof localStorage !== "undefined" && localStorage.getItem("staff-formula-editor-mode") === "text" ? "text" : "blocks"));
  const setMode = (next) => { setModeState(next); try { localStorage.setItem("staff-formula-editor-mode", next); } catch { /* storage off */ } };
  const [activeLine, setActiveLine] = useState("main-0");
  const termList = (names) => names.map((name) => ({ name, help: TERMS[name] || DAY_TERMS[name] || "A line above" }));
  const [lookbackWeekly, setLookbackWeekly] = useState(40);
  const lines = set.lines || [];
  const extras = set.extraLines || [];
  const setExtras = (next) => onChange({ ...set, extraLines: next });
  const changeExtra = (index, patch) => setExtras(extras.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  const setLines = (next) => onChange({ ...set, lines: next });
  const changeLine = (index, patch) => setLines(lines.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  const move = (index, by) => {
    const next = [...lines];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    setLines(next);
  };
  const errors = [...lines.map((_, index) => lineError(lines, index)), ...extras.map((_, index) => extraError(set, index))];
  const setErrors = useMemo(() => (errors.some(Boolean) ? [] : validateFormulaSet(set)), [set, errors.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  const preview = useMemo(() => {
    if (errors.some(Boolean)) return null;
    // Sample: the last day listed is the statutory holiday when ticked.
    const dayHours = parseHours(sampleDays);
    const last = dayHours.length - 1;
    const holiday = statDay && last >= 0 ? dayHours[last] : 0;
    const days = dayHours.map((_, index) => ({ rate: SAMPLE_RATE, vacationPayPercent: SAMPLE_VACATION,
      ...(statDay && index === last ? { isHoliday: true, isStatHoliday: true, holidayHours: holiday, statHolidayHours: holiday, premiumHolidayHours: holiday } : {}) }));
    const lookbackHours = sampleLookback(lookbackWeekly, MAX_LOOKBACK_DAYS);
    try { return runFormulaSet(set, { dayHours, days, holidayHours: holiday, statHolidayHours: holiday, premiumHolidayHours: holiday, overtimeExcludedHours: holiday,
      lookback: { dayHours: lookbackHours, dayRates: lookbackHours.map(() => SAMPLE_RATE), dayVacation: lookbackHours.map(() => SAMPLE_VACATION) } }); } catch { return null; }
  }, [set, sampleDays, statDay, lookbackWeekly, errors.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  const extraTotals = (name) => (preview?.extraHours || []).filter((item) => item.name === name).reduce((n, item) => n + item.hours, 0);
  // What a line pays in the sample week: hours × $20 × multiplier, or the amount.
  const extraValue = (line) => (line.kind === "amount" ? dollars(extraTotals(line.name)) : `${hours(extraTotals(line.name))} · ${dollars(extraTotals(line.name) * SAMPLE_RATE * Number(line.multiplier ?? 1))}`);

  return <div className="staff-formula-editor">
    <div className="staff-policy-row">
      <div className="staff-policy-copy"><label htmlFor={`${id}-name`}>Name</label></div>
      <div className="staff-policy-control staff-policy-control--wide"><input id={`${id}-name`} required maxLength={80} value={set.name} onChange={(event) => onChange({ ...set, name: event.target.value })} /></div>
    </div>
    <div className="staff-policy-row">
      <div className="staff-policy-copy"><label htmlFor={`${id}-summary`}>In plain words</label><p>What everyone sees instead of the formulas. One sentence per line, for example "Overtime: hours over 44 in the week."</p></div>
      <div className="staff-policy-control staff-policy-control--wide"><textarea id={`${id}-summary`} rows={3} className="staff-formula-summary" value={(set.summary || []).join("\n")}
        onChange={(event) => onChange({ ...set, summary: event.target.value.split("\n").slice(0, 10).map((line) => line.slice(0, 200)) })} /></div>
    </div>

    <div className="staff-formula-mode" role="radiogroup" aria-label="How to write formulas">
      <button type="button" role="radio" aria-checked={mode === "blocks"} className={mode === "blocks" ? "is-active" : ""} onClick={() => setMode("blocks")}><FiGrid aria-hidden /> Build with blocks</button>
      <button type="button" role="radio" aria-checked={mode === "text"} className={mode === "text" ? "is-active" : ""} onClick={() => setMode("text")}><FiEdit3 aria-hidden /> Type formulas</button>
    </div>
    <p className="staff-policy-footnote">
      Lines run top to bottom; each line's name can be used by the lines below it. Define <code>regular_hours</code> and <code>overtime_hours</code>, and <code>double_time_hours</code> if you pay it. The three must add up to <code>week_hours</code>. Other lines (for example <code>holiday_pay_hours</code>) are shown on the timesheet as extra results.
    </p>

    <ol className="staff-formula-lines" aria-label="Formula lines">
      {lines.map((line, index) => <li key={index} className={errors[index] ? "has-error" : ""}>
        <div className="staff-formula-line">
          <input aria-label={`Line ${index + 1} name`} className="staff-formula-name" value={line.name} maxLength={40} spellCheck={false} onChange={(event) => changeLine(index, { name: event.target.value.trim().toLowerCase() })} />
          <span aria-hidden="true">=</span>
          {mode === "text"
            ? <input aria-label={`Line ${index + 1} formula`} className="staff-formula-expression" value={line.expression} maxLength={500} spellCheck={false} placeholder="max(week_hours - 44, 0)" aria-invalid={Boolean(errors[index])} aria-describedby={errors[index] ? `${id}-err-${index}` : undefined} onChange={(event) => changeLine(index, { expression: event.target.value })} />
            : <code className="staff-formula-expression staff-formula-expression--readonly" title="The formula as text">{line.expression || "—"}</code>}
          {preview && <output className="staff-formula-value" title="Result for the sample week">{hours(preview.lines[index]?.hours)}</output>}
          <span className="staff-formula-actions">
            <button type="button" aria-label={`Move line ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)}><FiArrowUp aria-hidden /></button>
            <button type="button" aria-label={`Move line ${index + 1} down`} disabled={index === lines.length - 1} onClick={() => move(index, 1)}><FiArrowDown aria-hidden /></button>
            <button type="button" aria-label={`Remove line ${index + 1}`} disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, i) => i !== index))}><FiTrash2 aria-hidden /></button>
          </span>
        </div>
        {mode === "blocks" && <FormulaBlocks label={`Line ${index + 1} (${line.name})`} expression={line.expression} invalid={Boolean(errors[index])}
          showPalette={activeLine === `main-${index}`} onActivate={() => setActiveLine(`main-${index}`)}
          terms={termList([...Object.keys(TERMS), ...lines.slice(0, index).map((item) => item.name)])} onChange={(expression) => changeLine(index, { expression })} />}
        {errors[index] && <p className="staff-formula-error" id={`${id}-err-${index}`} role="alert">{errors[index]}</p>}
      </li>)}
    </ol>
    <h3 className="staff-formula-heading">Extra lines</h3>
    <p className="staff-policy-footnote">Paid on top of recorded time and added as their own lines on the daily timesheet and the payroll export, for example an overtime premium or public holiday pay. Every recorded hour is already paid once at the day's rate, so overtime at 1.5× is an <strong>hours</strong> line of <code>overtime_hours</code> with multiplier 0.5. An <strong>amount</strong> line gives money, for example holiday pay from <code>regular_wages_last_days(28)</code>. <strong>Per week</strong> lines appear once, on the week's last worked day; <strong>per day</strong> lines are worked out for every day and can use day terms such as <code>is_stat_holiday</code> (your statutory holidays in Staff settings) and <code>day_rate</code>.</p>
    {extras.length > 0 && <ol className="staff-formula-lines staff-formula-lines--extra" aria-label="Extra-hours lines">
      {extras.map((line, index) => { const error = errors[lines.length + index]; return <li key={index} className={error ? "has-error" : ""}>
        <div className="staff-formula-line staff-formula-line--extra">
          <input aria-label={`Extra line ${index + 1} label`} className="staff-formula-label" value={line.label || ""} maxLength={60} placeholder="Label on the timesheet" onChange={(event) => changeExtra(index, { label: event.target.value })} />
          <select aria-label={`Extra line ${index + 1} frequency`} value={line.per} onChange={(event) => changeExtra(index, { per: event.target.value })}><option value="week">Per week</option><option value="day">Per day</option></select>
          <input aria-label={`Extra line ${index + 1} name`} className="staff-formula-name" value={line.name} maxLength={40} spellCheck={false} onChange={(event) => changeExtra(index, { name: event.target.value.trim().toLowerCase() })} />
          <span aria-hidden="true">=</span>
          {mode === "text"
            ? <input aria-label={`Extra line ${index + 1} formula`} className="staff-formula-expression" value={line.expression} maxLength={500} spellCheck={false} aria-invalid={Boolean(error)} onChange={(event) => changeExtra(index, { expression: event.target.value })} />
            : <code className="staff-formula-expression staff-formula-expression--readonly" title="The formula as text">{line.expression || "—"}</code>}
          {preview && <output className="staff-formula-value" title={`Total for the sample week at $${SAMPLE_RATE} an hour`}>{extraValue(line)}</output>}
          <span className="staff-formula-actions"><button type="button" aria-label={`Remove extra line ${index + 1}`} onClick={() => setExtras(extras.filter((_, i) => i !== index))}><FiTrash2 aria-hidden /></button></span>
        </div>
        {mode === "blocks" && <FormulaBlocks label={`Extra line ${index + 1} (${line.label || line.name})`} expression={line.expression} invalid={Boolean(error)}
          showPalette={activeLine === `extra-${index}`} onActivate={() => setActiveLine(`extra-${index}`)}
          terms={termList([...Object.keys(TERMS), ...(line.per === "day" ? Object.keys(DAY_TERMS) : []), ...lines.map((item) => item.name), ...extras.slice(0, index).filter((item) => item.per === "week").map((item) => item.name)])}
          onChange={(expression) => changeExtra(index, { expression })} />}
        <div className="staff-formula-extra-meta">
          <input aria-label={`Extra line ${index + 1} description`} value={line.description || ""} maxLength={300} placeholder="In plain words: what this line adds and when" onChange={(event) => changeExtra(index, { description: event.target.value })} />
          <label className="staff-formula-check"><input type="checkbox" checked={line.required === true} onChange={(event) => changeExtra(index, { required: event.target.checked })} /> Required by law</label>
        </div>
        <div className="staff-formula-extra-meta staff-formula-extra-pay">
          <label>Gives <select aria-label={`Extra line ${index + 1} kind`} value={line.kind === "amount" ? "amount" : "hours"}
            onChange={(event) => changeExtra(index, event.target.value === "amount" ? { kind: "amount", multiplier: undefined, type: line.type === "premium" || !line.type ? "other" : line.type } : { kind: "hours", multiplier: line.multiplier ?? 1, type: line.type === "other" || !line.type ? "premium" : line.type })}>
            <option value="hours">Hours (× the day's rate)</option><option value="amount">An amount ($)</option></select></label>
          {line.kind !== "amount" && <label>Multiplier <input aria-label={`Extra line ${index + 1} multiplier`} type="number" min={0.01} max={MAX_MULTIPLIER} step={0.01} value={line.multiplier ?? 1}
            onChange={(event) => changeExtra(index, { multiplier: event.target.value === "" ? undefined : Number(event.target.value) })} /></label>}
          <label>Earning type <select aria-label={`Extra line ${index + 1} earning type`} value={line.type || (line.kind === "amount" ? "other" : "premium")} onChange={(event) => changeExtra(index, { type: event.target.value })}>
            {Object.entries(EARNING_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        </div>
        {error && <p className="staff-formula-error" role="alert">{error}</p>}
      </li>; })}
    </ol>}
    <div className="staff-formula-toolbar">
      <button type="button" className="workforce-button" disabled={lines.length >= MAX_LINES} onClick={() => setLines([...lines, { name: `line_${lines.length + 1}`, expression: "0" }])}><FiPlus aria-hidden /> Add line</button>
      <button type="button" className="workforce-button" disabled={extras.length >= MAX_EXTRA_LINES} onClick={() => setExtras([...extras, { name: `extra_${extras.length + 1}`, label: "Holiday worked premium", per: "day", kind: "hours", multiplier: 0.5, type: "holiday_premium", expression: "day_premium_holiday_hours" }])}><FiPlus aria-hidden /> Add extra line</button>
      {onDelete && <button type="button" className="workforce-button" onClick={onDelete}><FiTrash2 aria-hidden /> Delete formula rule set</button>}
    </div>
    {setErrors.length > 0 && <div className="staff-formula-error staff-formula-error--set" role="alert">{setErrors.map((message) => <p key={message}>{message}</p>)}</div>}

    <fieldset className="staff-formula-preview">
      <legend>Try it with a sample week</legend>
      <label>Hours per day <input value={sampleDays} onChange={(event) => setSampleDays(event.target.value)} placeholder="10, 10, 10, 10, 10" /></label>
      <label className="staff-formula-check"><input type="checkbox" checked={statDay} onChange={(event) => setStatDay(event.target.checked)} /> Last day is a statutory holiday (worked at a premium)</label>
      <label>Hours per week before this week <input type="number" min={0} max={168} step={0.25} value={lookbackWeekly} onChange={(event) => setLookbackWeekly(event.target.value)} title="Used by hours_last_days(n), regular_wages_last_days(n) and the other look-back functions, spread over 5 days a week" /></label>
      <p className="staff-policy-footnote">Paid at ${SAMPLE_RATE} an hour with {SAMPLE_VACATION}% vacation pay.</p>
      {preview ? <p>
        week_hours = {hours(preview.terms.week_hours)} → {OUTPUTS.map((name) => <span key={name}> <strong>{name.replace(/_hours$/, "").replace("_", " ")}</strong> {hours(preview.outputs[name])}</span>)}
      </p> : <p>Fix the lines above to see results.</p>}
      {preview?.extraHours?.some((item) => item.hours > 0) && <p>Extra lines: {preview.extraHours.filter((item) => item.hours > 0).map((item, i) => <span key={i}> <strong>{item.label}</strong> day {item.dayIndex + 1}: {item.kind === "amount" ? dollars(item.hours) : `${hours(item.hours)} × ${item.multiplier} = ${dollars(item.hours * SAMPLE_RATE * item.multiplier)}`};</span>)}</p>}
    </fieldset>

    <details className="staff-policy-advanced">
      <summary>Terms and functions you can use</summary>
      <dl className="staff-formula-help">
        {Object.entries(TERMS).map(([name, help]) => <div key={name}><dt><code>{name}</code></dt><dd>{help}</dd></div>)}
        {Object.entries(DAY_TERMS).map(([name, help]) => <div key={name}><dt><code>{name}</code> <small>per day</small></dt><dd>{help}</dd></div>)}
        {Object.entries(FUNCTIONS).map(([name, fn]) => <div key={name}><dt><code>{name}()</code></dt><dd>{fn.help}</dd></div>)}
        <div><dt>Operators</dt><dd><code>+ - * / %</code>, <code>( )</code>, <code>&gt; &gt;= &lt; &lt;= == !=</code>, <code>and or not</code>, <code>condition ? a : b</code></dd></div>
      </dl>
      <p className="staff-policy-footnote">Templates are starting points: confirm them against your province's current employment standards. Submitted and approved weeks keep the formula they were calculated with.</p>
    </details>
  </div>;
}
