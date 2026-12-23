import type { CheckState } from "./checkState";

export function CheckboxBox({
  state,
  tone = "blue",
}: {
  state: CheckState;
  tone?: "blue" | "green";
}) {
  const colors =
    state === "none"
      ? tone === "green"
        ? "border-[var(--accent-green)]/50"
        : "border-[var(--text-muted)]/25"
      : tone === "green"
        ? "border-[var(--accent-green)] text-[var(--accent-green)]"
        : "border-[var(--accent-blue)] text-[var(--accent-blue)]";
  return (
    <span
      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] border transition-all duration-150 ${colors}`}
    >
      {state === "all" && (
        <svg
          width="10"
          height="10"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      )}
      {state === "some" && (
        <span className="h-[2px] w-[8px] rounded-full bg-current" />
      )}
    </span>
  );
}
