import { FaCaretDown, FaCaretUp } from "react-icons/fa";

/** Shared visual anchor for every floating popover. */
export default function PopoverCaret({ placement = "bottom", className = "" }) {
  const Icon = placement === "top" ? FaCaretDown : FaCaretUp;
  return (
    <span className={`app-popover-caret app-popover-caret--${placement} ${className}`.trim()} aria-hidden="true">
      <Icon />
    </span>
  );
}
