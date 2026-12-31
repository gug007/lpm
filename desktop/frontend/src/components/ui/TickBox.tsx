import { CheckIcon } from "../icons";

/** The filled tick of a row that can be picked. */
export function TickBox({ on }: { on: boolean }) {
  return (
    <span
      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4.5px] border-[1.5px] transition-colors ${
        on
          ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-primary)]"
          : "border-[color-mix(in_srgb,var(--text-muted)_75%,transparent)]"
      }`}
    >
      {on && <CheckIcon />}
    </span>
  );
}
