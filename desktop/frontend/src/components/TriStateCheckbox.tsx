import { useEffect, useRef } from "react";
import { CheckboxBox } from "./CheckboxBox";
import type { CheckState } from "./checkState";

export function TriStateCheckbox({
  state,
  onToggle,
  disabled,
  ariaLabel,
  stopPropagation,
}: {
  state: CheckState;
  onToggle: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  stopPropagation?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = state === "some";
  }, [state]);
  return (
    <label
      className="relative flex shrink-0 cursor-pointer items-center rounded-[4px] outline-offset-2 outline-[var(--accent-blue)] has-[:focus-visible]:outline-2"
      onClick={stopPropagation ? (e) => e.stopPropagation() : undefined}
    >
      <CheckboxBox state={state} />
      <input
        ref={inputRef}
        type="checkbox"
        checked={state === "all"}
        onChange={onToggle}
        disabled={disabled}
        aria-label={ariaLabel}
        className="sr-only"
      />
    </label>
  );
}
