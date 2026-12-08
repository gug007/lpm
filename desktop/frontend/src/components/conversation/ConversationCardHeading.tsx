import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ROW_HOVER } from "./conversationScope";
import type { CardFold } from "./useListedFold";

const HEADING = "flex h-9 w-full min-w-0 items-center gap-2 px-3 text-[13px]";

// A card's top line: what it holds, after an icon. With `fold` it's the button
// that shuts the card down to this line and opens it again.
export function ConversationCardHeading({
  icon: Icon,
  title,
  aside,
  fold,
}: {
  icon: LucideIcon;
  title: ReactNode;
  aside?: ReactNode;
  fold?: CardFold;
}) {
  const line = (
    <>
      <Icon size={14} aria-hidden="true" className="shrink-0 text-[var(--text-secondary)]" />
      <span className="min-w-0 truncate font-semibold text-[var(--text-primary)]">{title}</span>
      {aside}
    </>
  );
  if (!fold) return <div className={HEADING}>{line}</div>;
  return (
    <button type="button" aria-expanded={fold.open} onClick={fold.onToggle} className={`${HEADING} text-left ${ROW_HOVER}`}>
      {line}
      <ChevronRight
        size={12}
        aria-hidden="true"
        className={`ml-auto shrink-0 text-[var(--text-muted)] transition-transform ${fold.open ? "rotate-90" : ""}`}
      />
    </button>
  );
}
