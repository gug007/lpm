import type { MouseEvent } from "react";

// A text action in an opened computer's details, the size of the text around it.
export function RowLink({
  label,
  onClick,
  disabled,
  destructive,
  active,
  expanded,
}: {
  label: string;
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  destructive?: boolean;
  active?: boolean;
  // Set for a link that opens a menu: whether it is open.
  expanded?: boolean;
}) {
  const color = destructive
    ? "text-[var(--accent-red-text)]"
    : active
      ? "text-[var(--accent-amber-text)]"
      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-expanded={expanded}
      className={`font-medium underline-offset-2 hover:underline disabled:opacity-50 ${color}`}
    >
      {label}
    </button>
  );
}
