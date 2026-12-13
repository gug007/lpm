import { Check } from "lucide-react";

interface TalkMenuOptionProps {
  label: string;
  on: boolean;
  autoFocus?: boolean;
  onClick: () => void;
}

// One choice in a Talk menu, with a check when it's picked.
export function TalkMenuOption({ label, on, autoFocus, onClick }: TalkMenuOptionProps) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={on}
      autoFocus={autoFocus}
      onClick={onClick}
      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:bg-[var(--bg-hover)] focus-visible:text-[var(--text-primary)]"
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="flex w-3.5 shrink-0 justify-end text-[var(--accent-green)]">{on && <Check size={13} />}</span>
    </button>
  );
}
