import type { MouseEvent, ReactNode } from "react";

interface HistoryRowActionProps {
  title: string;
  // Its row is highlighted: only then is it shown, clicked or reached by Tab.
  active: boolean;
  pressed?: boolean;
  tone: string;
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
  children: ReactNode;
}

export function HistoryRowAction({ title, active, pressed, tone, onClick, children }: HistoryRowActionProps) {
  return (
    <button
      type="button"
      tabIndex={active ? 0 : -1}
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
      aria-pressed={pressed}
      title={title}
      aria-label={title}
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)] ${
        active ? "pointer-events-auto" : ""
      } ${tone}`}
    >
      {children}
    </button>
  );
}
