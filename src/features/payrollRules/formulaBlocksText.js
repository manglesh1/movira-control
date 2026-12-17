import { FUNCTIONS, tokenize } from "./payFormula.js";

// Formula text <-> blocks for FormulaBlocks.jsx.
export function toTokens(expression) {
  if (!String(expression || "").trim()) return [];
  return tokenize(String(expression)).filter((token) => token.type !== "end").map(({ type, value }) => ({ type, value }));
}

// Tokens back to text, spaced the way people write formulas.
export function toText(tokens) {
  let text = "";
  tokens.forEach((token, index) => {
    const previous = tokens[index - 1];
    const tight = !previous || token.value === ")" || token.value === "," || previous.value === "("
      || (token.value === "(" && previous.type === "name" && FUNCTIONS[previous.value])
      || (previous.type === "op" && ["-", "!"].includes(previous.value) && (!tokens[index - 2] || (tokens[index - 2].type === "op" && tokens[index - 2].value !== ")")));
    text += (tight ? "" : " ") + String(token.value);
  });
  return text;
}
