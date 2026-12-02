import { ArrowDown } from "lucide-react";

// Back to the newest entry, with how many came in since the reader scrolled up.
export function ConversationJumpButton({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Scroll to latest"
      onClick={onClick}
      className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-secondary)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] shadow-lg hover:bg-[var(--bg-hover)]"
    >
      <ArrowDown size={13} aria-hidden="true" />
      {count > 0 && <span className="tabular-nums">{count} new</span>}
    </button>
  );
}
