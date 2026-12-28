import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { PendingPrompt } from "../../conversation/pending";
import { useConfirmFlash } from "../../hooks/useConfirmFlash";
import type { ConversationScroll } from "./useConversationScroll";

export const NO_TURNS: ReadonlySet<string> = new Set();

/** What became of a prompt sent without scrolling, whose bubble is out of sight. */
export type SentNote = "sent" | "failed" | null;

// Where the reader is once a prompt goes out: at the end, to watch it land, or
// where they were when it was sent without scrolling, or by lpm once its time
// came. The turn going on, `liveTurn`, would fold its work away from under a reader
// who isn't at the end as a prompt lands, so it's kept `unfolded` until they are.
export function useSentPrompts(
  pending: PendingPrompt[],
  { atEnd, jumpToEnd, keepToEnd, stay }: ConversationScroll,
  liveTurn: string | undefined,
  setUnfolded: Dispatch<SetStateAction<ReadonlySet<string>>>,
): SentNote {
  const [sent, flashSent] = useConfirmFlash();
  const shown = useRef(pending);
  useLayoutEffect(() => {
    const newest = pending[pending.length - 1];
    // By which one it is: one sent again takes the place of the one that failed.
    const sentNow = newest && !shown.current.some((prompt) => prompt.id === newest.id);
    shown.current = pending;
    if (!sentNow) return;
    if (newest.later) return keepToEnd();
    if (!newest.stay || !stay()) return jumpToEnd();
    flashSent();
  }, [pending, jumpToEnd, keepToEnd, stay, flashSent]);
  const [turn, setTurn] = useState(liveTurn);
  if (turn !== liveTurn) {
    setTurn(liveTurn);
    const landed = liveTurn !== undefined || pending.some((prompt) => !prompt.failed);
    if (turn !== undefined && landed && !atEnd) setUnfolded((was) => new Set([...was, turn]));
  }
  useEffect(() => {
    if (atEnd) setUnfolded(NO_TURNS);
  }, [atEnd, setUnfolded]);
  if (pending.some((prompt) => prompt.stay && prompt.failed)) return "failed";
  return sent ? "sent" : null;
}
