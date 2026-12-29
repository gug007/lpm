import { useRef, useState } from "react";
import type { AgentDialog, AgentDialogOption } from "../agentDialog";
import { providerMeta, statusProvider } from "../agentStatus";
import { useAskSummary } from "../hooks/useAskSummary";
import type { SidebarAgentRow } from "../sidebarAgents";
import { AgentAskStep } from "./AgentAskStep";
import { AskInFullButton } from "./askInFull/AskInFullButton";
import { AskInFullLoaded, loadAskInFull } from "./askInFull/AskInFullLoaded";
import { ConversationAskFolded } from "./conversation/ConversationAskFolded";
import { ConversationAskTabs } from "./conversation/ConversationAskTabs";
import { ASK_SURFACE } from "./conversation/conversationScope";
import { LineCounts } from "./LineCounts";
import { SidebarAskAbout } from "./SidebarAskAbout";
import { SidebarAskAnswers } from "./SidebarAskAnswers";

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
  /** Goes to another of a form's questions; absent where the agent's computer
   *  can't from here. */
  onTab?: (to: number) => void;
  onOpen: () => void;
}

/** What a waiting agent asks, under its sidebar row: its chat's question card,
 *  smaller and without the header, as the row says who waits and for how long.
 *  Its choices answer from there, and it opens in full beside the sidebar. */
export function SidebarAgentAskCard({
  projectName,
  agent,
  dialog,
  lead,
  waiting,
  stuck,
  onPick,
  onWrite,
  onTab,
  onOpen,
}: SidebarAgentAskCardProps) {
  const card = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState<HTMLElement | null>(null);
  // About to be opened in full: it's read ahead, to open at once.
  const [near, setNear] = useState(false);
  const { title, path, counts, purpose, folder, ...about } = useAskSummary(
    providerMeta(statusProvider(agent.key)).short,
    dialog,
  );
  return (
    <div className={`${lead} pb-1.5 pr-2`}>
      <div
        ref={card}
        onPointerEnter={() => void loadAskInFull()}
        className={`ml-4 flex flex-col gap-[9px] rounded-[12px] p-2.5 [--terminal-bg:var(--bg-sidebar)] ${ASK_SURFACE}`}
      >
        {dialog.tabs && onTab ? (
          <ConversationAskTabs tabs={dialog.tabs} compact disabled={waiting} onPick={onTab} />
        ) : (
          <AgentAskStep tabs={dialog.tabs} />
        )}
        <div className="flex flex-col gap-1">
          <div className="flex items-start justify-between gap-1.5">
            <div
              title={path}
              className="flex max-h-60 min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 overflow-y-auto text-[12.5px] font-semibold leading-[17px] text-[var(--text-primary)]"
            >
              <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{title}</span>
              {counts && <LineCounts {...counts} className="text-[10.5px] font-medium" />}
            </div>
            <AskInFullButton open={full !== null} onToggle={() => setFull(full ? null : card.current)} onNear={setNear} />
          </div>
          {purpose && (
            <div className="whitespace-pre-wrap text-[11.5px] leading-4 text-[var(--text-secondary)] [overflow-wrap:anywhere]">
              {purpose}
            </div>
          )}
          {folder && (
            <div dir="rtl" title={path} className="truncate text-left font-mono text-[10.5px] leading-4 text-[var(--text-muted)]">
              <bdi>{folder}</bdi>
            </div>
          )}
        </div>
        <ConversationAskFolded dialog={dialog} />
        <SidebarAskAbout {...about} />
        <SidebarAskAnswers
          // What was written in the other goes on here once it closes.
          key={full ? "in full" : "here"}
          terminalId={agent.terminalId ?? ""}
          dialog={dialog}
          disabled={waiting}
          onPick={onPick}
          onWrite={onWrite}
        />
        {stuck && (
          <div className="text-[10.5px] leading-snug text-[var(--text-muted)]">
            That didn't reach the agent.{" "}
            <button type="button" onClick={onOpen} className="underline underline-offset-2 hover:text-[var(--text-primary)]">
              Answer in the terminal
            </button>
          </div>
        )}
      </div>
      {(full || near) && (
        <AskInFullLoaded
          projectName={projectName}
          agent={agent}
          card={full}
          dialog={dialog}
          waiting={waiting}
          stuck={stuck}
          onPick={onPick}
          onWrite={onWrite}
          onTab={onTab}
          onOpen={onOpen}
          onClose={() => setFull(null)}
        />
      )}
    </div>
  );
}
