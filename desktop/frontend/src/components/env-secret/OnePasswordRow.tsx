import type { ReactNode } from "react";

interface OnePasswordRowProps {
  title: string;
  detail: string;
  icon: ReactNode;
  active: boolean;
  onPick: () => void;
  onHover: () => void;
}

export function OnePasswordRow({ title, detail, icon, active, onPick, onHover }: OnePasswordRowProps) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      onClick={onPick}
      onMouseMove={onHover}
      ref={(el) => {
        if (active) el?.scrollIntoView({ block: "nearest" });
      }}
      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] ${
        active ? "bg-[var(--bg-hover)] text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
      }`}
    >
      <span className="flex shrink-0 text-[var(--text-muted)]">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{title}</span>
      {detail && <span className="max-w-[45%] shrink-0 truncate text-[11px] text-[var(--text-muted)]">{detail}</span>}
    </button>
  );
}
