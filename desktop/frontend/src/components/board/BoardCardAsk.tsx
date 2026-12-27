import type { AgentDialog } from "../../agentDialog";
import { useAgentAnswer } from "../../hooks/useAgentAnswer";
import { AgentAskOptions } from "../AgentAskOptions";
import { AgentAskStep } from "../AgentAskStep";
import { choiceClass } from "./boardChoice";

interface BoardCardAskProps {
  terminalId: string;
  dialog: AgentDialog;
  /** Opens the card's chat, for what can't be answered in one click. */
  onOpen: () => void;
}

/** What a card's agent asks, what it's about, and every choice it offers. An
 *  MCP server's form is filled in from its chat. */
export function BoardCardAsk({ terminalId, dialog, onOpen }: BoardCardAskProps) {
  const { answer, waiting, stuck } = useAgentAnswer(terminalId, dialog, onOpen);
  return (
    <div className="flex flex-col gap-1.5 border-t border-[var(--border)] px-3 py-2">
      <AgentAskStep tabs={dialog.tabs} />
      {dialog.question && (
        <div className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words text-[11.5px] font-medium leading-snug text-[var(--text-primary)]">
          {dialog.question}
        </div>
      )}
      {dialog.details.map((detail) => (
        <div
          key={detail}
          title={detail}
          className="line-clamp-3 break-words font-mono text-[10.5px] leading-snug text-[var(--text-secondary)]"
        >
          {detail}
        </div>
      ))}
      <div className="flex flex-wrap gap-1" role="group" aria-label="Answers" onClick={(e) => e.stopPropagation()}>
        {dialog.mcpForm && (
          <button type="button" onClick={onOpen} className={choiceClass(true)}>
            Fill in the form
          </button>
        )}
        <AgentAskOptions
          terminalId={terminalId}
          dialog={dialog}
          disabled={waiting}
          onPick={(option) => void answer(option)}
          className={choiceClass}
        />
      </div>
      {stuck && (
        <div className="text-[10.5px] leading-snug text-[var(--text-muted)]">
          That didn't reach the agent. Open its chat to answer there.
        </div>
      )}
    </div>
  );
}
