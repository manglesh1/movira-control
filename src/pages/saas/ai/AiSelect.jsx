import { Children } from "react";
import SearchableSelect from "../../../components/common/SearchableSelect";

// Keep the same option values and change handlers as the existing Control forms.
export default function AiSelect({ children, options, value, disabled, onChange, "aria-label": label }) {
  const items = options ?? Children.toArray(children).map(({ props }) => {
    const text = Children.toArray(props.children).join("");
    return { label: text, value: props.value ?? text, disabled: props.disabled };
  });
  return <SearchableSelect className="ac-select" menuClassName="ac-select-menu" aria-label={label} value={value}
    options={items} disabled={disabled} menuMinWidth={240}
    searchPlaceholder={"Search " + label.toLowerCase()}
    onChange={next => {
      if (next !== String(value ?? "")) onChange({ target: { value: next } });
    }} />;
}
