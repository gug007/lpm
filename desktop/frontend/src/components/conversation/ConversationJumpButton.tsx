import { ArrowDown, BellRing } from "lucide-react";
import { useAgentDialog } from "../../agentDialogScreen";
import { AGENT_STATE_LABEL } from "../../agentStatus";
import { FLOATING_PILL, FLOATING_SURFACE } from "./conversationScope";

const PILL = `${FLOATING_PILL} bottom-3 max-w-[calc(100%-2rem)] gap-1.5 px-3 py-1.5 text-[var(--text-primary)]`;
const PLAIN = `${FLOATING_SURFACE} hover:bg-[var(--bg-hover)]`;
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
      <button type="button" onClick={onClick} className={`${PILL} ${WAITING}`}>
        <BellRing size={13} aria-hidden="true" className="shrink-0 text-[var(--accent-amber-text)]" />
        <span className="shrink-0">{AGENT_STATE_LABEL["needs-you"]}</span>
        {question && <span className="min-w-0 truncate font-normal text-[var(--text-secondary)]">· {question}</span>}
      </button>
    );
  }
  return (
    <button type="button" aria-label="Scroll to latest" onClick={onClick} className={`${PILL} ${PLAIN}`}>
      <ArrowDown size={13} aria-hidden="true" className="shrink-0" />
      {count > 0 && <span className="shrink-0 tabular-nums">{count} new</span>}
      {count > 0 && latest && <span className="min-w-0 truncate font-normal text-[var(--text-secondary)]">· {latest}</span>}
    </button>
  );
}
