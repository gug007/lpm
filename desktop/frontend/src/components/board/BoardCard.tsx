import { memo } from "react";
import { Eye, EyeOff, Maximize2 } from "lucide-react";
import { PAUSED_TONE } from "../../agentPause";
import { AGENT_STATE_LABEL, AGENT_STATE_TONE } from "../../agentStatus";
import { openBoardChat } from "../../boardChat";
import { PREVIEW_SIZES, previewShown, type BoardCard as Card } from "../../boardModel";
import { useBoard } from "../../store/board";
import { useTerminalTargets } from "../../store/terminalTargets";
import { AgentShellChip } from "../AgentShellChip";
import { AgentStateIcon } from "../AgentStateIcon";
import { SidebarAgentElapsed } from "../SidebarAgentElapsed";
import { BoardCardChat } from "./BoardCardChat";
import { BoardCardMeta } from "./BoardCardMeta";
import { BoardCardPreview, PREVIEW_NOTE, previewHeight } from "./BoardCardPreview";
import { BoardCardReply } from "./BoardCardReply";

const BORDER: Partial<Record<Card["group"], string>> = {
  "needs-you": "border-[var(--accent-amber)]/60",
  error: "border-[var(--accent-red)]/60",
};

const ICON_BUTTON =
  "flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";

/** One agent on the board: its task named in the colour of its state, as the
 *  sidebar names it, where it runs, its chat or its terminal's last lines and a
 *  way to answer it. A click opens its chat over the board. */
export const BoardCard = memo(function BoardCard({ card, projectLabel }: { card: Card; projectLabel: string }) {
  const { agent, group } = card;
  const shown = useBoard((s) => previewShown(card, s.hidden, s.overrides));
  const setPreview = useBoard((s) => s.setPreview);
  // An agent whose chat can't be read from here (one that isn't Claude Code or
  // Codex, or a tab this window never opened) shows its terminal.
  const chat = useTerminalTargets((s) =>
    s.byProject[card.project.name]?.find((t) => t.id === agent.terminalId)?.chat ?? null,
  );
  const asChat = useBoard((s) => s.kind === "chat");
  const rows = useBoard((s) => PREVIEW_SIZES[s.size].rows);
  const seen = group === "seen";
  const tone = seen ? "text-[var(--text-primary)]" : agent.pause ? PAUSED_TONE : AGENT_STATE_TONE[agent.state];
  const state = `${AGENT_STATE_LABEL[agent.state]}${seen ? ", seen" : ""}`;
  return (
    <div
      data-board-project={card.project.name}
      data-board-agent={agent.key}
      onClick={() => void openBoardChat(card)}
      className={`group/card flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl border bg-[var(--bg-secondary)] transition-colors hover:border-[var(--text-muted)] data-[linked]:border-[var(--text-muted)] ${
        BORDER[group] ?? "border-[var(--border)]"
      }`}
    >
      <div className="flex min-w-0 items-center gap-1.5 px-3 pb-0.5 pt-2.5">
        <button
          type="button"
          title={`${state} — ${agent.title}`}
          className={`min-w-0 flex-1 truncate rounded text-left text-[12.5px] font-medium outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-muted)] ${tone}`}
        >
          {agent.title}
        </button>
        {agent.shared.length > 0 && (
          <span className="shrink-0 text-[10px] tabular-nums text-[var(--text-muted)]">+{agent.shared.length}</span>
        )}
        {agent.pause ? (
          <AgentShellChip pause={agent.pause} />
        ) : (
          <span className="flex shrink-0 items-center gap-1 text-[11px] text-[var(--text-muted)]">
            <AgentStateIcon state={agent.state} muted={seen} />
            <SidebarAgentElapsed agent={agent} />
          </span>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setPreview(card.key, !shown);
          }}
          className={ICON_BUTTON}
          aria-pressed={shown}
          aria-label={shown ? `Hide the preview of ${agent.title}` : `Show the preview of ${agent.title}`}
          title={shown ? "Hide this preview" : "Show this preview"}
        >
          {shown ? <Eye size={13} /> : <EyeOff size={13} />}
        </button>
        <button
          type="button"
          className={ICON_BUTTON}
          aria-label={`Open the chat of ${agent.title}`}
          title="Open the chat"
        >
          <Maximize2 size={12} />
        </button>
      </div>
      <BoardCardMeta project={card.project} projectLabel={projectLabel} />
      {shown &&
        (asChat && chat ? (
          <BoardCardChat
            project={card.project.name}
            session={chat}
            live={agent.state === "working" || agent.state === "needs-you"}
          />
        ) : agent.terminalId ? (
          <BoardCardPreview terminalId={agent.terminalId} />
        ) : (
          <div style={{ height: previewHeight(rows) }} className={PREVIEW_NOTE}>
            Its tab is closed
          </div>
        ))}
      {agent.state === "needs-you" && agent.terminalId && (
        <BoardCardReply terminalId={agent.terminalId} agentName={agent.provider} />
      )}
    </div>
  );
});
