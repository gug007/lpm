import type { ReactNode } from "react";
import { CheckboxBox } from "../CheckboxBox";
import type { CheckState } from "../checkState";

/** A checkbox whose whole row can be clicked. */
export function DiskCheckbox({
  state,
  onToggle,
  className,
  children,
}: {
  state: CheckState;
  onToggle: (on: boolean) => void;
  className: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={state === "some" ? "mixed" : state === "all"}
      onClick={() => onToggle(state !== "all")}
      className={`flex min-w-0 flex-1 items-center rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] ${className}`}
    >
      <CheckboxBox state={state} />
      {children}
    </button>
  );
}
