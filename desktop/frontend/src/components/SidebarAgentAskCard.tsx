import type { AgentDialog, AgentDialogOption } from "../agentDialog";
import { dialogAbout } from "../agentDialogAbout";
import { AgentAskOptions } from "./AgentAskOptions";

const optionClass = (primary: boolean) =>
  `flex min-w-0 items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-[11px] transition-colors disabled:opacity-50 ${
    primary
      ? "bg-[var(--text-primary)] text-[var(--bg-primary)] hover:opacity-90"
      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
  }`;

interface SidebarAgentAskCardProps {
  dialog: AgentDialog;
  lead: string;
  waiting: boolean;
  stuck: boolean;
  onPick: (option: AgentDialogOption) => void;
  onOpen: () => void;
}

/** What a waiting agent asks, under its sidebar row, with its own choices to
 *  answer from there. */
export function SidebarAgentAskCard({ dialog, lead, waiting, stuck, onPick, onOpen }: SidebarAgentAskCardProps) {
  const { why, what } = dialogAbout(dialog);
  return (
    <div className={`${lead} pb-1.5 pr-2`}>
      <div className="ml-4 flex flex-col gap-1.5 rounded-md border border-[var(--accent-amber)]/30 bg-[var(--accent-amber)]/[0.06] px-2 py-1.5">
        {dialog.question && (
          <div className="max-h-60 overflow-y-auto whitespace-pre-wrap text-[11.5px] font-medium leading-snug text-[var(--text-primary)]">
            {dialog.question}
          </div>
        )}
        {what.length > 0 && (
          <div className="max-h-60 overflow-y-auto whitespace-pre-wrap font-mono text-[10.5px] leading-snug text-[var(--text-primary)] [overflow-wrap:anywhere]">
            {why.length > 0 && <div className="mb-1 text-[var(--text-secondary)]">{why.join("\n")}</div>}
            <div>{what.join("\n")}</div>
          </div>
        )}
        <div className="flex flex-col gap-0.5" role="group" aria-label="Answers">
          <AgentAskOptions dialog={dialog} disabled={waiting} onPick={onPick} className={optionClass} />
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
