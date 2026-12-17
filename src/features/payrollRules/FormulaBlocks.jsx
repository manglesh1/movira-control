import { useState } from "react";
import { FiX } from "react-icons/fi";
import { FUNCTIONS, LOOKBACK_FUNCTIONS } from "./payFormula.js";
import { toText, toTokens } from "./formulaBlocksText.js";

// Build a formula from blocks instead of typing it. Drag a block from the
// palette (or click it) into the formula; drag blocks inside the formula to
// reorder them; click a gap to choose where the next block goes. The formula
// is still saved as text, so typed and built formulas are the same thing.

const OPERATORS = [
  { value: "+", label: "+" }, { value: "-", label: "−" }, { value: "*", label: "×" }, { value: "/", label: "÷" },
  { value: "(", label: "(" }, { value: ")", label: ")" }, { value: ",", label: "," },
  { value: ">", label: ">" }, { value: ">=", label: "≥" }, { value: "<", label: "<" }, { value: "<=", label: "≤" }, { value: "==", label: "=" },
  { value: "?", label: "then" }, { value: ":", label: "otherwise" }, { value: "&&", label: "and" }, { value: "||", label: "or" },
];
const SHOWN = { "*": "×", "/": "÷", "-": "−", ">=": "≥", "<=": "≤", "==": "=", "?": "then", ":": "otherwise", "&&": "and", "||": "or", "!": "not" };
const FUNCTION_ORDER = ["max", "min", "daily_over", "daily_upto", "hours_last_days", "days_worked_last_days", "if", "round", "floor", "ceil", "abs"];

const DRAG_TYPE = "application/x-movira-formula-block";

export default function FormulaBlocks({ expression, onChange, terms, label, invalid, showPalette = true, onActivate }) {
  let tokens = null;
  try { tokens = toTokens(expression); } catch { tokens = null; }
  const [caret, setCaret] = useState(null);
  const [dropAt, setDropAt] = useState(null);
  const at = caret == null || !tokens ? tokens?.length || 0 : Math.min(caret, tokens.length);
  const commit = (next, nextCaret) => { onChange(toText(next)); setCaret(nextCaret); };
  const insert = (blocks, index = at, caretOffset = blocks.length) => {
    const next = [...tokens.slice(0, index), ...blocks, ...tokens.slice(index)];
    commit(next, index + caretOffset);
  };
  const blocksFor = (item) => {
    // Look-back functions start with 28 days; the number is edited in its block.
    if (item.kind === "fn" && LOOKBACK_FUNCTIONS.includes(item.value)) return { blocks: [{ type: "name", value: item.value }, { type: "op", value: "(" }, { type: "num", value: 28 }, { type: "op", value: ")" }], caret: 4 };
    if (item.kind === "fn") return { blocks: [{ type: "name", value: item.value }, { type: "op", value: "(" }, { type: "op", value: ")" }], caret: 2 };
    if (item.kind === "num") return { blocks: [{ type: "num", value: item.value ?? 1 }], caret: 1 };
    return { blocks: [{ type: item.kind === "op" ? "op" : "name", value: item.value }], caret: 1 };
  };
  const add = (item, index) => { const { blocks, caret: offset } = blocksFor(item); insert(blocks, index, offset); };
  const remove = (index) => commit(tokens.filter((_, i) => i !== index), index);
  const setNumber = (index, value) => commit(tokens.map((token, i) => (i === index ? { ...token, value: value === "" ? 0 : value } : token)), caret);

  const onDragOver = (index) => (event) => {
    if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = event.dataTransfer.effectAllowed === "move" ? "move" : "copy";
    setDropAt(index);
  };
  const onDrop = (index) => (event) => {
    event.preventDefault();
    setDropAt(null);
    let data;
    try { data = JSON.parse(event.dataTransfer.getData(DRAG_TYPE)); } catch { return; }
    if (data.move != null) {
      const from = data.move;
      const moved = tokens[from];
      const rest = tokens.filter((_, i) => i !== from);
      const target = index > from ? index - 1 : index;
      commit([...rest.slice(0, target), moved, ...rest.slice(target)], target + 1);
    } else add(data, index);
  };
  const drag = (payload, effect) => (event) => {
    event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(payload));
    event.dataTransfer.setData("text/plain", payload.value != null ? String(payload.value) : "");
    event.dataTransfer.effectAllowed = effect;
  };

  if (!tokens) return <p className="staff-formula-blocks__broken">This formula has characters blocks can't show. Switch to typing to fix it.</p>;

  const gap = (index) => <span key={`gap-${index}`} className={`staff-formula-blocks__gap${at === index ? " is-caret" : ""}${dropAt === index ? " is-drop" : ""}`}
    onDragOver={onDragOver(index)} onDragLeave={() => setDropAt(null)} onDrop={onDrop(index)}
    onClick={() => setCaret(index)} role="button" tabIndex={-1} aria-label={`Put the next block at position ${index + 1}`} />;

  const paletteItem = (item) => <button type="button" key={`${item.kind}-${item.value}`} className={`staff-formula-block is-${item.kind}`} draggable
    onDragStart={drag(item, "copy")} onClick={() => add(item)} title={item.help} aria-label={`Add ${item.label}${item.help ? `: ${item.help}` : ""}`}>{item.label}</button>;

  return <div className={`staff-formula-blocks${invalid ? " has-error" : ""}${showPalette ? " is-active" : ""}`} onFocusCapture={onActivate} onClickCapture={onActivate} onDragEnterCapture={onActivate}>
    <div className="staff-formula-blocks__strip" role="group" aria-label={`${label}: formula blocks`} onDragOver={onDragOver(tokens.length)} onDrop={onDrop(tokens.length)}>
      {gap(0)}
      {tokens.map((token, index) => [
        <span key={`t-${index}`} className={`staff-formula-block in-formula is-${token.type === "num" ? "num" : token.type === "op" ? "op" : FUNCTIONS[token.value] && tokens[index + 1]?.value === "(" ? "fn" : "term"}`}
          draggable onDragStart={drag({ move: index }, "move")} onClick={() => setCaret(index + 1)}>
          {token.type === "num"
            ? <input type="number" step="any" aria-label={`Number in ${label}`} value={token.value} onClick={(event) => event.stopPropagation()} onChange={(event) => setNumber(index, event.target.value)} />
            : <span>{SHOWN[token.value] || token.value}</span>}
          <button type="button" className="staff-formula-block__remove" aria-label={`Remove ${SHOWN[token.value] || token.value}`} onClick={(event) => { event.stopPropagation(); remove(index); }}><FiX aria-hidden /></button>
        </span>,
        gap(index + 1),
      ])}
      {!tokens.length && <span className="staff-formula-blocks__empty">Drag blocks here, or click them below</span>}
    </div>
    {showPalette && <div className="staff-formula-blocks__palette" aria-label={`Blocks for ${label}`}>
      <div><span>Terms</span>{terms.map((term) => paletteItem({ kind: "term", value: term.name, label: term.name, help: term.help }))}</div>
      <div><span>Functions</span>{FUNCTION_ORDER.map((name) => paletteItem({ kind: "fn", value: name, label: `${name}( )`, help: FUNCTIONS[name].help }))}</div>
      <div><span>Maths</span>{paletteItem({ kind: "num", value: 1, label: "123", help: "A number you type in" })}{OPERATORS.map((op) => paletteItem({ kind: "op", value: op.value, label: op.label }))}</div>
    </div>}
  </div>;
}
