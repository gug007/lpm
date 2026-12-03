import type { MouseEvent } from "react";
import type { LucideIcon } from "lucide-react";
import { Tooltip } from "../ui/Tooltip";

export interface EntryAction {
  label: string;
  icon: LucideIcon;
  onClick: (e: MouseEvent) => void;
  /** Its menu is open: the button keeps its tooltip down, and the card stays up. */
  expanded?: boolean;
}

// What an entry offers: a row that stays under it when `inline`, otherwise a
// card shown while it's hovered or holds the focus. Its right-click menu has
// the rest.
export function ConversationEntryActions({
  actions,
  className,
  inline,
}: {
  actions: EntryAction[];
  className: string;
  inline?: boolean;
}) {
  const buttons = actions.map(({ label, icon: Icon, onClick, expanded }) => (
    <Tooltip key={label} content={label} side="top">
      <button
        type="button"
        aria-label={label}
        aria-haspopup={expanded === undefined ? undefined : "menu"}
        aria-expanded={expanded}
        onClick={onClick}
        className={`flex h-6 w-6 items-center justify-center rounded-md hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${expanded ? "bg-[var(--bg-hover)] text-[var(--text-primary)]" : inline ? "text-[var(--text-muted)]" : "text-[var(--text-secondary)]"}`}
      >
        <Icon size={13} aria-hidden="true" />
      </button>
    </Tooltip>
  ));
  if (inline) {
    return (
      <div data-find-skip className={`flex items-center gap-0.5 ${className}`}>
        {buttons}
      </div>
    );
  }
  const shown = actions.some((a) => a.expanded)
    ? "opacity-100"
    : "pointer-events-none opacity-0 group-focus-within/entry:pointer-events-auto group-focus-within/entry:opacity-100 group-hover/entry:pointer-events-auto group-hover/entry:opacity-100";
  return (
    <div data-find-skip className={`absolute z-10 transition-opacity ${shown} ${className}`}>
      <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] p-0.5 shadow-sm">
        {buttons}
      </div>
    </div>
  );
}
