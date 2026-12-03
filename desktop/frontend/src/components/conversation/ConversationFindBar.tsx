import { useEffect, useRef, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Loader2, Search, X } from "lucide-react";
import { findResultsLabel } from "../terminal/terminalFind";
import type { ConversationFind } from "./useConversationFind";

function BarButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md px-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

// Find in the conversation, over its top right corner. `focusKey` changes each
// time the shortcut asks again, to land in the field.
export function ConversationFindBar({
  find,
  focusKey,
  more,
  loadingEarlier,
  onEarlier,
}: {
  find: ConversationFind;
  focusKey: number;
  /** Earlier entries aren't loaded yet. */
  more: boolean;
  loadingEarlier: boolean;
  onEarlier: () => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, [focusKey]);
  const asked = find.query.trim() !== "";
  return (
    <div
      data-find-skip
      role="search"
      className="absolute right-4 top-2 z-20 flex w-[min(380px,calc(100%-2rem))] items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] py-1 pl-2.5 pr-1 shadow-lg"
    >
      <Search size={13} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
      <input
        ref={field}
        value={find.query}
        onChange={(e) => find.search(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            find.step(e.shiftKey ? -1 : 1);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            find.close();
          }
        }}
        placeholder="Find in the chat"
        aria-label="Find in the chat"
        spellCheck={false}
        className="h-6 min-w-0 flex-1 bg-transparent text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
      />
      {asked && (
        <span aria-live="polite" className="shrink-0 px-1 text-xs tabular-nums text-[var(--text-muted)]">
          {findResultsLabel({ index: find.current, count: find.count })}
        </span>
      )}
      {asked && more && (
        <BarButton label="Search earlier entries" onClick={onEarlier} disabled={loadingEarlier}>
          {loadingEarlier ? <Loader2 size={12} className="animate-spin" /> : <span className="text-xs font-medium">Earlier</span>}
        </BarButton>
      )}
      <BarButton label="Previous match" onClick={() => find.step(-1)} disabled={find.count === 0}>
        <ChevronUp size={14} />
      </BarButton>
      <BarButton label="Next match" onClick={() => find.step(1)} disabled={find.count === 0}>
        <ChevronDown size={14} />
      </BarButton>
      <BarButton label="Close" onClick={find.close}>
        <X size={13} />
      </BarButton>
    </div>
  );
}
