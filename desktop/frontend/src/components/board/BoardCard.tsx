import { memo, useRef } from "react";
import { Eye, EyeOff } from "lucide-react";
import { LIMIT_LABEL, LIMIT_TONE } from "../../agentLimit";
import { PAUSED_TONE } from "../../agentPause";
import { AGENT_STATE_LABEL, AGENT_STATE_TONE } from "../../agentStatus";
import type { CardView } from "../../boardCardLayout";
import type { BoardLane } from "../../boardLanes";
import { openBoardChat } from "../../boardChat";
import { previewShown, type BoardCard as Card } from "../../boardModel";
import { agentName, PINNED_QUIET } from "../../sidebarAgents";
import { useNearView } from "../../hooks/useNearView";
import { useUnopenedSession } from "../../boardCardSession";
import { useBoard } from "../../store/board";
import { useOriginStatus } from "../../store/originStatus";
import { useTerminalTargets } from "../../store/terminalTargets";
import { ForkedName } from "../ForkedName";
import { AgentLimitChip } from "../AgentLimitChip";
import { AgentShellChip } from "../AgentShellChip";
import { AgentStateIcon } from "../AgentStateIcon";
import { SidebarAgentElapsed } from "../SidebarAgentElapsed";
import { CARD_BUTTON_CLASS, ON_CARD_HOVER_CLASS } from "./boardCardClass";
import { BoardCardChat } from "./BoardCardChat";
import { BoardCardFailure } from "./BoardCardFailure";
import { BoardCardLines } from "./BoardCardLines";
import { BoardCardPreview, PREVIEW_NOTE, previewHeight } from "./BoardCardPreview";
import { BoardCardRead } from "./BoardCardRead";
import { BoardCardReply } from "./BoardCardReply";
import { BoardCardSavedChat } from "./BoardCardSavedChat";
import { BoardCardTitleText } from "./BoardCardTitleText";
import { BoardLaneActions } from "./BoardLaneActions";
import { useBoardCardMenu } from "./useBoardCardMenu";

const WAITING_BORDER = "border-[var(--accent-amber)]/60";
const BORDER: Partial<Record<Card["group"], string>> = {
  "needs-you": WAITING_BORDER,
  error: "border-[var(--accent-red)]/60",
};

// The bell beside the title does the pulsing, so the card that needs the user
// most stays readable.
const TITLE_TONE: typeof AGENT_STATE_TONE = {
  ...AGENT_STATE_TONE,
  "needs-you": "text-[var(--accent-amber-text)]",
};

const EYE_BUTTON = `flex h-5 w-5 shrink-0 items-center justify-center text-[var(--text-muted)] ${CARD_BUTTON_CLASS} ${ON_CARD_HOVER_CLASS}`;

interface BoardCardProps {
  card: Card;
  projectLabel: string;
  // What it's named by and what shows under the name.
  view: CardView;
  /** The board's scrolling area: a card reads its chat only near view. */
  scroller: HTMLElement | null;
  /** The lane the card stands in, when the board shows lanes: it then offers
   *  that lane's next step. */
  lane?: BoardLane;
}

/** One agent on the board: named by its project or its task, the task in the
 *  colour of its state as the sidebar shows it, the lines the Board cards
 *  layout gives it, its chat or its terminal's last lines and a way to answer
 *  it. A click opens its chat over the board. */
export const BoardCard = memo(function BoardCard({ card, projectLabel, view, scroller, lane }: BoardCardProps) {
  const { agent, group } = card;
  const ref = useRef<HTMLDivElement>(null);
  const visible = useNearView(ref, scroller);
  const byProject = view.title === "project";
  const title = byProject ? projectLabel : agentName(agent);
  const shown = useBoard((s) => previewShown(card, s.hidden, s.overrides));
  const setPreview = useBoard((s) => s.setPreview);
  // Absent for a tab this window never opened.
  const target = useTerminalTargets((s) => s.byProject[card.project.name]?.find((t) => t.id === agent.terminalId));
  // An agent whose chat can't be read from here (one that isn't Claude Code or
  // Codex) shows its terminal.
  const chat = target?.chat ?? null;
  // With no screen to show yet, its saved chat stands in for either preview.
  const saved = useUnopenedSession(card, target !== undefined);
  const asChat = useBoard((s) => s.kind === "chat");
  const rows = useBoard((s) => s.rows);
  const failed = agent.state === "error" ? target : undefined;
  const chatShown = shown && asChat && chat !== null;
  const seen = group === "seen";
  const idle = group === "idle";
  // In Needs you though its agent asks nothing and hit no problem: what's stuck
  // is its branch.
  const held = lane === "needs-you" && group !== "needs-you" && group !== "error";
  const conflict = useOriginStatus((s) => held && !!s.entries[card.project.root]?.status.conflicted);
  const { onContextMenu, menu } = useBoardCardMenu(card, ref);
  const limit = agent.state === "error" ? agent.limit : undefined;
  const stateTone = seen || idle ? undefined : agent.pause ? PAUSED_TONE : limit ? LIMIT_TONE : TITLE_TONE[agent.state];
  const plain = idle ? "text-[var(--text-secondary)]" : "text-[var(--text-primary)]";
  const tone = (!byProject && stateTone) || plain;
  const fork = byProject ? undefined : agent.fork;
  const state = agent.quiet ? PINNED_QUIET[agent.quiet].state : limit ? LIMIT_LABEL : `${AGENT_STATE_LABEL[agent.state]}${seen ? ", seen" : ""}`;
  return (
    <>
      <div
        ref={ref}
        data-board-project={card.project.name}
        data-board-agent={agent.key}
        onClick={() => void openBoardChat(card)}
        onContextMenu={onContextMenu}
        className={`group/card flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl border bg-[var(--bg-secondary)] transition hover:border-[var(--text-muted)] data-[linked]:border-[var(--text-muted)] ${
          (limit ? WAITING_BORDER : BORDER[group]) ?? (held ? WAITING_BORDER : "border-[var(--border)]")
        } ${idle ? "opacity-60 focus-within:opacity-100 hover:opacity-100 data-[linked]:opacity-100" : ""}`}
      >
        <div className="flex min-w-0 items-center gap-1.5 px-3 pb-0.5 pt-2.5">
          <button
            type="button"
            title={`${state} — ${title}`}
            className={`min-w-0 flex-1 rounded text-left text-[12.5px] font-medium outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-muted)] ${fork ? "" : `truncate ${tone}`}`}
          >
            {fork ? (
              <ForkedName n={fork} className={tone}>
                <span className="min-w-0 truncate">{title}</span>
              </ForkedName>
            ) : (
              <BoardCardTitleText text={title} keepEnd={byProject} />
            )}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPreview(card.key, !shown);
            }}
            className={EYE_BUTTON}
            aria-pressed={shown}
            aria-label={shown ? `Hide the preview of ${title}` : `Show the preview of ${title}`}
            title={shown ? "Hide this preview" : "Show this preview"}
          >
            {shown ? <Eye size={13} /> : <EyeOff size={13} />}
          </button>
          {agent.shared.length > 0 && (
            <span className="shrink-0 text-[10px] tabular-nums text-[var(--text-muted)]">+{agent.shared.length}</span>
          )}
          {agent.pause ? (
            <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <AgentShellChip pause={agent.pause} />
              <SidebarAgentElapsed agent={agent} />
            </span>
          ) : (
            <BoardCardRead projectName={card.project.name} agent={agent} session={chat ?? saved}>
              {limit ? (
                <AgentLimitChip limit={limit} />
              ) : (
                <span className="flex shrink-0 items-center gap-1 text-[11px] text-[var(--text-muted)]">
                  <AgentStateIcon state={idle ? "idle" : agent.state} muted={seen} />
                  <SidebarAgentElapsed agent={agent} />
                </span>
              )}
            </BoardCardRead>
          )}
        </div>
        <BoardCardLines
          project={card.project}
          names={{
            task: agentName(agent),
            fork: agent.fork,
            project: projectLabel,
            agent: agent.provider,
            taskTone: stateTone,
          }}
          view={view}
        />
        {chat && target && (failed || chatShown) ? (
          <BoardCardChat
            project={card.project}
            terminalId={target.id}
            visible={visible}
            session={chat}
            live={agent.state === "working" || agent.state === "needs-you"}
            still={idle}
            failed={failed}
            preview={chatShown}
          />
        ) : (
          failed && <BoardCardFailure project={card.project} target={failed} />
        )}
        {saved && <BoardCardSavedChat card={card} session={saved} visible={visible} preview={shown} />}
        {shown &&
          !chatShown &&
          !saved &&
          (agent.terminalId ? (
            <BoardCardPreview terminalId={agent.terminalId} />
          ) : (
            <div style={{ height: previewHeight(rows) }} className={PREVIEW_NOTE}>
              Its tab is closed
            </div>
          ))}
        {agent.state === "needs-you" && agent.terminalId && !saved && (
          <BoardCardReply
            terminalId={agent.terminalId}
            since={agent.since}
            agentName={agent.provider}
            onOpen={() => void openBoardChat(card)}
          />
        )}
        {lane && (
          <BoardLaneActions
            lane={lane}
            cardKey={card.key}
            project={card.project}
            projectLabel={projectLabel}
            conflict={conflict}
          />
        )}
      </div>
      {menu}
    </>
  );
});
