import type { AgentDialog } from "../../agentDialog";
import { dialogAbout } from "../../agentDialogAbout";
import { useAgentAnswer } from "../../hooks/useAgentAnswer";
import { AgentAskOptions } from "../AgentAskOptions";
import { AgentAskStep } from "../AgentAskStep";
import { ConversationAskFolded } from "../conversation/ConversationAskFolded";

const choiceClass = (primary: boolean) =>
  `flex min-w-0 items-center gap-[7px] rounded-[5px] px-[7px] py-[3px] text-left text-[11.5px] leading-[1.4] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50 ${
    primary ? "bg-[var(--bg-hover)]" : ""
  }`;

interface MiniViewAskProps {
  terminalId: string;
  /** When its agent began to wait. */
  since?: number | null;
  dialog: AgentDialog;
  /** The height of the output it stands in for, past which the question scrolls. */
  height: number;
  /** Opens the tab, for a choice that needs typing. */
  onOpen: () => void;
}

/** What a mini view's agent asks, in place of its output: the question whole,
 *  the command or change it is about, and every choice, to answer from there. */
export function MiniViewAsk({ terminalId, since, dialog, height, onOpen }: MiniViewAskProps) {
  const { answer, waiting, stuck } = useAgentAnswer(terminalId, dialog, onOpen, since);
  const { why, what } = dialogAbout(dialog);
  return (
    <div className="flex max-h-[calc(100vh-200px)] flex-col gap-[5px] overflow-y-auto px-1.5 pb-[7px] pt-2">
      <div style={{ maxHeight: height }} className="flex shrink-0 flex-col gap-1.5 overflow-y-auto px-[7px]">
        <AgentAskStep tabs={dialog.tabs} />
        <ConversationAskFolded dialog={dialog} />
        {dialog.question && (
          <div className="whitespace-pre-wrap text-[12px] font-medium leading-[1.4] text-[var(--text-primary)] [overflow-wrap:anywhere]">
            {dialog.question}
          </div>
        )}
        {what.length > 0 && (
          <div className="whitespace-pre-wrap font-mono text-[10.5px] leading-[15px] text-[var(--text-primary)] [overflow-wrap:anywhere]">
            {why.length > 0 && <div className="text-[var(--text-secondary)]">{why.join("\n")}</div>}
            <div>{what.join("\n")}</div>
          </div>
        )}
      </div>
      <div
        role="group"
        aria-label="Answers"
        onClick={(e) => e.stopPropagation()}
        className="flex shrink-0 cursor-default flex-col gap-px"
      >
        <AgentAskOptions
          terminalId={terminalId}
          dialog={dialog}
          disabled={waiting}
          onPick={(option) => void answer(option)}
          explain="beside"
          className={choiceClass}
        />
      </div>
      {stuck && (
        <div className="shrink-0 px-[7px] text-[10.5px] leading-snug text-[var(--text-muted)]">
          That didn't reach the agent. Open its tab to answer there.
        </div>
      )}
    </div>
  );
}
