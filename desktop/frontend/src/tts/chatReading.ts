import { useEffect, useRef, type RefObject } from "react";
import type { AgentSessionRef } from "../agentSession";
import { copyableSelection } from "../components/copyableText";
import { useTTSStore, type ReadingOrigin } from "../store/tts";
import { newestReply, type NewestReply } from "./newestReply";
import { readLastAnswer } from "./readLastAnswer";
import { plainParts } from "./speechParts";

// The chats on screen and how each is read aloud, by its tab: what the shortcut
// reads where a tab shows its chat rather than its terminal.
interface ChatReader {
  read: () => void;
  newest: () => NewestReply | undefined;
}

const chats = new Map<string, ChatReader>();

export const chatReader = (terminalId: string): ChatReader | undefined => chats.get(terminalId);

// What's selected in the chat: an answer's words as they'd be copied, or
// whatever else the selection takes in.
function selectedIn(scroller: HTMLElement | null): string {
  const selection = document.getSelection();
  if (!scroller || !selection || selection.isCollapsed || selection.rangeCount === 0) return "";
  const { commonAncestorContainer: at } = selection.getRangeAt(0);
  if (!scroller.contains(at)) return "";
  const answer = (at instanceof Element ? at : at.parentElement)?.closest<HTMLElement>("[data-answer]");
  return (answer ? copyableSelection(answer) : selection.toString()).trim();
}

/** Lets the shortcut read this chat while it's the one its tab shows: the words
 *  selected in it, or its last reply. `session` is null for a chat whose
 *  answers can be taken only from the page. */
export function useChatReader(
  active: boolean,
  scroller: RefObject<HTMLElement | null>,
  session: AgentSessionRef | null,
  origin: (() => ReadingOrigin) | undefined,
): void {
  const read = useRef(() => {});
  read.current = () => {
    const from = origin?.() ?? null;
    const words = selectedIn(scroller.current);
    if (words) return void useTTSStore.getState().read(plainParts(words), null, from);
    const reply = newestReply(scroller);
    if (reply) reply.read();
    else if (from) void readLastAnswer(session, from);
  };
  const terminalId = active ? origin?.().terminalId : undefined;
  useEffect(() => {
    if (!terminalId) return;
    const mine: ChatReader = { read: () => read.current(), newest: () => newestReply(scroller) };
    chats.set(terminalId, mine);
    return () => {
      if (chats.get(terminalId) === mine) chats.delete(terminalId);
    };
  }, [terminalId, scroller]);
}
