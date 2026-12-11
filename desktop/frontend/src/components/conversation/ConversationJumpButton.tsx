import { ArrowDown } from "lucide-react";
import { FLOATING_PILL, FLOATING_SURFACE } from "./conversationScope";

const PILL = `${FLOATING_PILL} bottom-3 h-7 max-w-[calc(100%-2rem)] gap-1.5 text-[var(--text-primary)]`;
const PADDED = "pl-2.5 pr-3";
// --bg-hover is a 6% wash in the conversation surface, which let the transcript
// show through the button; --bg-active stays opaque.
const PLAIN = `${FLOATING_SURFACE} group hover:border-[color-mix(in_srgb,var(--text-primary)_30%,transparent)] hover:bg-[var(--bg-active)]`;

// Back to the newest entry, saying what's there: how many came in since the
// reader scrolled up, and the newest.
export function ConversationJumpButton({
  count,
  latest,
  onClick,
}: {
  count: number;
  latest?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label="Scroll to latest"
      onClick={onClick}
      className={`${PILL} ${PLAIN} ${count > 0 ? PADDED : "w-7 justify-center"}`}
    >
      <ArrowDown
        size={14}
        strokeWidth={2.25}
        aria-hidden="true"
        className="shrink-0 transition-transform group-hover:translate-y-[1.5px] motion-reduce:transition-none"
      />
      {count > 0 && <span className="shrink-0 tabular-nums">{count} new</span>}
      {count > 0 && latest && <span className="min-w-0 truncate font-normal text-[var(--text-secondary)]">· {latest}</span>}
    </button>
  );
}
