import { AlertCircle, ArrowDown, Check, Play } from "lucide-react";
import { FLOATING_PILL, FLOATING_SURFACE } from "./conversationScope";
import type { SentNote } from "./useSentPrompts";

const PILL = `${FLOATING_PILL} bottom-3 h-7 max-w-[calc(100%-2rem)] gap-1.5 text-[var(--text-primary)]`;
const PADDED = "pl-2.5 pr-3";
// --bg-hover is a 6% wash in the conversation surface, which let the transcript
// show through the button; --bg-active stays opaque.
const PLAIN = `${FLOATING_SURFACE} group hover:border-[color-mix(in_srgb,var(--text-primary)_30%,transparent)] hover:bg-[var(--bg-active)]`;

// Back to the newest entry, saying what's there: how many came in since the
// reader scrolled up, and the newest. A prompt sent from up there without
// scrolling lands out of sight, so for a moment it says that it went, or until
// the reader sees to it, that it didn't. A video that got ready meanwhile comes
// first, and is where it leads.
export function ConversationJumpButton({
  count,
  latest,
  note = null,
  onClick,
  toReadyVideo = null,
}: {
  count: number;
  latest?: string;
  note?: SentNote;
  onClick: () => void;
  toReadyVideo?: (() => void) | null;
}) {
  if (toReadyVideo && !note) {
    return (
      <button type="button" onClick={toReadyVideo} className={`${PILL} ${PLAIN} ${PADDED}`}>
        <Play size={11} fill="currentColor" aria-hidden="true" className="shrink-0 text-[var(--accent-violet-text)]" />
        Video ready
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-label={note === "failed" ? "Message didn't reach the agent. Scroll to latest" : "Scroll to latest"}
      onClick={onClick}
      className={`${PILL} ${PLAIN} ${count > 0 || note ? PADDED : "w-7 justify-center"}`}
    >
      <ArrowDown
        size={14}
        strokeWidth={2.25}
        aria-hidden="true"
        className="shrink-0 transition-transform group-hover:translate-y-[1.5px] motion-reduce:transition-none"
      />
      {note === "sent" && (
        <span className="flex shrink-0 items-center gap-1">
          <Check size={13} aria-hidden="true" className="text-[var(--accent-green-text)]" />
          Sent
        </span>
      )}
      {note === "failed" && (
        <span className="flex shrink-0 items-center gap-1 text-[var(--accent-red-text)]">
          <AlertCircle size={13} aria-hidden="true" />
          Didn't reach the agent
        </span>
      )}
      {!note && count > 0 && (
        <>
          <span className="shrink-0 tabular-nums">{count} new</span>
          {latest && <span className="min-w-0 truncate font-normal text-[var(--text-secondary)]">· {latest}</span>}
        </>
      )}
    </button>
  );
}
