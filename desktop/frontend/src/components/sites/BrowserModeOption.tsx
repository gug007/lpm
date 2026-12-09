import type { ReactNode } from "react";

// One of the two browsers a project's agents can use, as a card to pick.
export function BrowserModeOption({
  title,
  badge,
  picked,
  disabled,
  onPick,
  children,
}: {
  title: string;
  badge?: string;
  picked: boolean;
  disabled: boolean;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <label
      className={`flex min-w-0 flex-[1_1_15rem] cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors ${
        picked
          ? "border-[var(--accent-blue)] bg-[var(--accent-blue)]/8"
          : "border-[var(--border)] hover:bg-[var(--bg-hover)]"
      }`}
    >
      <input
        type="radio"
        name="agent-browser"
        checked={picked}
        disabled={disabled}
        onChange={onPick}
        className="mt-[3px] h-3.5 w-3.5 shrink-0 accent-[var(--accent-blue)]"
      />
      <span className="flex min-w-0 flex-col gap-1">
        <span className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-primary)]">
          {title}
          {badge && (
            <span className="rounded bg-[var(--bg-active)] px-1 py-px text-[10px] font-normal text-[var(--text-secondary)]">
              {badge}
            </span>
          )}
        </span>
        {children}
      </span>
    </label>
  );
}
