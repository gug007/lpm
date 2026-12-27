import type { ReactNode } from "react";

interface StartMenuItemProps {
  icon: ReactNode;
  label: string;
  hint?: string;
  muted?: boolean;
  onClick: () => void;
}

export function StartMenuItem({ icon, label, hint, muted, onClick }: StartMenuItemProps) {
  const tone = muted ? "text-[var(--text-muted)] hover:text-[var(--text-primary)]" : "text-[var(--text-primary)]";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 px-4 py-2 text-left text-[13px] transition-colors hover:bg-[var(--bg-hover)] ${tone}`}
    >
      <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">{icon}</span>
      <span className="flex-1 truncate">{label}</span>
      {hint && <span className="text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </button>
  );
}
