import { useMemo } from "react";
import type { AgentSessionRef } from "../../agentSession";
import { openBoardChat } from "../../boardChat";
import type { BoardCard } from "../../boardModel";
import { useConversationFeed } from "../../conversation/useConversationFeed";
import { waitingOn } from "../../conversation/waitingOn";
import { useBoard } from "../../store/board";
import { openToReply } from "../../store/composerDrafts";
import { BoardCardWaiting } from "./BoardCardWaiting";
import { BoardChatLines } from "./BoardChatLines";
import { scheduleBoardRead } from "./boardReads";

interface BoardCardSavedChatProps {
  card: BoardCard;
  session: AgentSessionRef;
  visible: boolean;
  /** The card's preview is on. */
  preview: boolean;
}

/** An agent's saved chat in a tab this window hasn't opened: the end of it, and
 *  what the agent waits on when it needs the user. */
export function BoardCardSavedChat({ card, session, visible, preview }: BoardCardSavedChatProps) {
  const { agent, project, group } = card;
  const uncovered = useBoard((s) => s.chat === null);
  const asks = agent.state === "needs-you";
  const live = asks || agent.state === "working";
  const { list } = useConversationFeed(project.name, session, {
    active: visible && uncovered && (preview || asks),
    live,
    once: group === "idle",
    schedule: (read) => scheduleBoardRead(project.name, read),
  });
  const waiting = useMemo(
    () => (asks ? waitingOn(list.items, agent.provider) : null),
    [asks, list.items, agent.provider],
  );
  const open = () => void openBoardChat(card);
  const reply = () => {
    if (agent.terminalId) openToReply(agent.terminalId);
    open();
  };
  return (
    <>
      {preview && <BoardChatLines list={list} live={live} />}
      {asks && <BoardCardWaiting waiting={preview && waiting?.closing ? null : waiting} onReply={reply} onOpen={open} />}
    </>
  );
}
