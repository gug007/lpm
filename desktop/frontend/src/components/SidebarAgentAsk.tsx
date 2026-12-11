import { useAgentDialog } from "../agentDialogScreen";
import { useAgentAnswer } from "../hooks/useAgentAnswer";
import { AgentAskOptions } from "./AgentAskOptions";

const optionClass = (primary: boolean) =>
  `flex min-w-0 items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-[11px] transition-colors disabled:opacity-50 ${
    primary
      ? "bg-[var(--text-primary)] text-[var(--bg-primary)] hover:opacity-90"
      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
  }`;

interface SidebarAgentAskProps {
  terminalId: string;
  lead: string;
  onOpen: () => void;
}

/** Under a task waiting on the user: what its agent asks, read off its
 *  terminal, with the agent's own choices to answer from here — in a pick-many
 *  question, boxes to tick and the Submit that moves on. */
export function SidebarAgentAsk({ terminalId, lead, onOpen }: SidebarAgentAskProps) {
  const dialog = useAgentDialog(terminalId);
  const { answer, waiting, stuck } = useAgentAnswer(terminalId, dialog, onOpen);

  if (!dialog || dialog.mcpForm) return null;

  return (
    <div className={`${lead} pb-1.5 pr-2`}>
      <div className="ml-4 flex flex-col gap-1.5 rounded-md border border-[var(--accent-amber)]/30 bg-[var(--accent-amber)]/[0.06] px-2 py-1.5">
        {dialog.question && (
          <div className="whitespace-pre-line text-[11.5px] font-medium leading-snug text-[var(--text-primary)]">
            {dialog.question}
          </div>
        )}
        {dialog.details.map((detail) => (
          <div
            key={detail}
            title={detail}
            className="truncate font-mono text-[10.5px] leading-snug text-[var(--text-secondary)]"
          >
            {detail}
          </div>
        ))}
        <div className="flex flex-col gap-0.5" role="group" aria-label="Answers">
          <AgentAskOptions
            dialog={dialog}
            disabled={waiting}
            onPick={(option) => void answer(option)}
            className={optionClass}
          />
        </div>
        {stuck && (
          <div className="text-[10.5px] leading-snug text-[var(--text-muted)]">
            That didn't reach the agent.{" "}
            <button type="button" onClick={onOpen} className="underline underline-offset-2 hover:text-[var(--text-primary)]">
              Answer in the terminal
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
