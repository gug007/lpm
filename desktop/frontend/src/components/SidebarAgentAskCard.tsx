import { lazy, Suspense, useRef, useState } from "react";
import type { AgentDialog, AgentDialogOption } from "../agentDialog";
import { dialogAbout } from "../agentDialogAbout";
import { questionStep } from "../agentDialogForm";
import type { SidebarAgentRow } from "../sidebarAgents";
import { AgentAskOptions } from "./AgentAskOptions";
import { AgentAskStep } from "./AgentAskStep";
import { AskInFullButton } from "./askInFull/AskInFullButton";

// Loaded when first opened: it draws what the chat does, which the sidebar has
// no other need of.
const AskInFull = lazy(() => import("./askInFull/AskInFull").then((m) => ({ default: m.AskInFull })));

const optionClass = (primary: boolean) =>
  `flex min-w-0 items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-[11px] transition-colors disabled:opacity-50 ${
    primary
      ? "bg-[var(--text-primary)] text-[var(--bg-primary)] hover:opacity-90"
      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
  }`;

interface SidebarAgentAskCardProps {
  projectName: string;
  agent: Pick<SidebarAgentRow, "key" | "terminalId" | "title" | "since">;
  dialog: AgentDialog;
  lead: string;
  waiting: boolean;
  stuck: boolean;
  onPick: (option: AgentDialogOption) => void;
  /** Absent where the agent's computer can't take a written answer from here. */
  onWrite?: (option: AgentDialogOption, text: string) => void;
  onOpen: () => void;
}

/** What a waiting agent asks, under its sidebar row, with its own choices to
 *  answer from there, and the way to see it all beside the sidebar. */
export function SidebarAgentAskCard({
  projectName,
  agent,
  dialog,
  lead,
  waiting,
  stuck,
  onPick,
  onWrite,
  onOpen,
}: SidebarAgentAskCardProps) {
  const card = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState<HTMLElement | null>(null);
  const { why, what } = dialogAbout(dialog);
  const stepped = questionStep(dialog.tabs) !== null;
  const question = dialog.question && (
    <div className="max-h-60 min-w-0 flex-1 overflow-y-auto whitespace-pre-wrap text-[11.5px] font-medium leading-snug text-[var(--text-primary)]">
      {dialog.question}
    </div>
  );
  return (
    <div className={`${lead} pb-1.5 pr-2`}>
      <div
        ref={card}
        className="ml-4 flex flex-col gap-1.5 rounded-md border border-[var(--accent-amber)]/30 bg-[var(--accent-amber)]/[0.06] px-2 py-1.5"
      >
        <div className="flex items-start justify-between gap-1">
          {stepped ? <AgentAskStep tabs={dialog.tabs} /> : question}
          <AskInFullButton open={full !== null} onToggle={() => setFull(full ? null : card.current)} />
        </div>
        {stepped && question}
        {what.length > 0 && (
          <div className="max-h-60 overflow-y-auto whitespace-pre-wrap font-mono text-[10.5px] leading-snug text-[var(--text-primary)] [overflow-wrap:anywhere]">
            {why.length > 0 && <div className="mb-1 text-[var(--text-secondary)]">{why.join("\n")}</div>}
            <div>{what.join("\n")}</div>
          </div>
        )}
        <div className="flex flex-col gap-0.5" role="group" aria-label="Answers">
          <AgentAskOptions
            // What was written in the other goes on here once it closes.
            key={full ? "in full" : "here"}
            terminalId={agent.terminalId ?? ""}
            dialog={dialog}
            disabled={waiting}
            onPick={onPick}
            onWrite={onWrite}
            explain="under"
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
      {full && (
        <Suspense fallback={null}>
          <AskInFull
            projectName={projectName}
            agent={agent}
            card={full}
            dialog={dialog}
            waiting={waiting}
            stuck={stuck}
            onPick={onPick}
            onWrite={onWrite}
            onOpen={onOpen}
            onClose={() => setFull(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
