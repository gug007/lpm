import { Plus } from "lucide-react";
import { XIcon } from "../icons";

export function SupportHeader({
  topic,
  onNewChat,
  onClose,
}: {
  topic: string;
  onNewChat?: () => void;
  onClose: () => void;
}) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--border)] pl-[18px] pr-3">
      <span
        aria-hidden="true"
        className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--text-primary)] text-[10px] font-bold tracking-[-0.02em] text-[var(--bg-primary)]"
      >
        lpm
        <span className="absolute -bottom-1 -right-1 h-[11px] w-[11px] rounded-full border-2 border-[var(--bg-primary)] bg-[var(--accent-green)]" />
      </span>
      <div className="flex min-w-0 flex-1 items-baseline gap-2.5">
        <h2 className="shrink-0 text-sm font-semibold text-[var(--text-primary)]">lpm support</h2>
        {topic ? (
          <span className="truncate text-xs text-[var(--text-muted)]">{topic}</span>
        ) : (
          <span className="truncate text-xs text-[var(--accent-green-text)]">Most bugs are fixed within a day</span>
        )}
      </div>
      {onNewChat && (
        <button
          type="button"
          onClick={onNewChat}
          className="flex h-7 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--bg-secondary)] pl-2 pr-2.5 text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Plus size={12} strokeWidth={2.2} />
          New chat
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      >
        <XIcon />
      </button>
    </header>
  );
}
