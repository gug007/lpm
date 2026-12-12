import { useEffect, useState } from "react";
import type { AgentSessionRef } from "../../agentSession";
import { failureOf } from "../../conversation/notices";
import { useConversationFeed } from "../../conversation/useConversationFeed";
import { useBoard } from "../../store/board";
import type { TerminalTargetInfo } from "../../store/terminalTargets";
import type { ProjectInfo } from "../../types";
import { BoardCardFailure } from "./BoardCardFailure";
import { BoardChatLines } from "./BoardChatLines";
import { scheduleBoardRead } from "./boardReads";

interface BoardCardChatProps {
  project: ProjectInfo;
  terminalId: string;
  visible: boolean;
  session: AgentSessionRef;
  /** The agent is at work or waiting on a question, so its chat is read often. */
  live: boolean;
  /** The agent sits idle, so its chat is read once until it wakes. */
  still: boolean;
  /** The agent's tab once its turn has failed: what went wrong then leads. */
  failed?: TerminalTargetInfo;
  /** The card's preview is on and shows the chat. */
  preview: boolean;
}

/** A card's agent's chat as its tab's Chat view reads it, newest at the
 *  bottom: what it was asked, each step it took and what it said. */
export function BoardCardChat({ project, terminalId, visible, session, live, still, failed, preview }: BoardCardChatProps) {
  // Under a chat opened over the board, the cards stop reading.
  const uncovered = useBoard((s) => s.chat === null);
  const [explained, setExplained] = useState(false);
  const { list } = useConversationFeed(project.name, session, {
    active: visible && uncovered && (preview || !explained),
    live,
    once: still,
    schedule: (read) => scheduleBoardRead(project.name, read),
  });
  const failure = failed ? failureOf(list.items) : null;

  // With no preview to keep up, the chat is read only until it says what failed.
  useEffect(() => setExplained(failure !== null), [failure]);

  return (
    <>
      {failed && <BoardCardFailure project={project} target={failed} text={failure?.text} />}
      {preview && (
        <BoardChatLines list={list} live={live} without={failure} fallbackTerminalId={visible ? terminalId : undefined} />
      )}
    </>
  );
}
