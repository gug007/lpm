import { ArrowDown, BellRing } from "lucide-react";
import { useAgentDialog } from "../../agentDialogScreen";
import { AGENT_STATE_LABEL } from "../../agentStatus";
import { FLOATING_PILL, FLOATING_SURFACE } from "./conversationScope";

const PILL = `${FLOATING_PILL} bottom-3 h-7 max-w-[calc(100%-2rem)] gap-1.5 text-[var(--text-primary)]`;
const PADDED = "pl-2.5 pr-3";
// --bg-hover is a 6% wash in the conversation surface, which let the transcript
// show through the button; --bg-active stays opaque.
const PLAIN = `${FLOATING_SURFACE} group hover:border-[color-mix(in_srgb,var(--text-primary)_30%,transparent)] hover:bg-[var(--bg-active)]`;
const WAITING =
  "border-[color-mix(in_srgb,var(--accent-amber)_50%,transparent)] bg-[color-mix(in_srgb,var(--accent-amber)_22%,var(--terminal-bg))] hover:bg-[color-mix(in_srgb,var(--accent-amber)_30%,var(--terminal-bg))]";

// Back to the newest entry, saying what's there: the question when the agent
// waits on one, else how many came in since the reader scrolled up, and the newest.
export function ConversationJumpButton({
  count,
  latest,
  terminalId,
  needsYou,
  onClick,
}: {
  count: number;
  latest?: string;
  terminalId: string;
  needsYou: boolean;
  onClick: () => void;
}) {
  const question = useAgentDialog(needsYou ? terminalId : null)?.question;
  if (needsYou) {
    return (
      <button type="button" onClick={onClick} className={`${PILL} ${PADDED} ${WAITING}`}>
        <BellRing size={13} aria-hidden="true" className="shrink-0 text-[var(--accent-amber-text)]" />
        <span className="shrink-0">{AGENT_STATE_LABEL["needs-you"]}</span>
        {question && <span className="min-w-0 truncate font-normal text-[var(--text-secondary)]">· {question}</span>}
      </button>
    );
  }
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
