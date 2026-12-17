import { useEffect, useLayoutEffect, useRef, type Dispatch, type SetStateAction } from "react";
import type { PendingPrompt } from "../../conversation/pending";
import { useConfirmFlash } from "../../hooks/useConfirmFlash";
import type { ConversationScroll } from "./useConversationScroll";

export const NO_TURNS: ReadonlySet<string> = new Set();

/** What became of a prompt sent without scrolling, whose bubble is out of sight. */
export type SentNote = "sent" | "failed" | null;

// Where the reader is once a prompt goes out: at the end, to watch it land, or
// where they were when it was sent without scrolling. The turn going on then,
// `liveTurn`, would fold its work away from under them as the prompt lands, so
// it's kept `unfolded` until they're back at the end.
export function useSentPrompts(
  pending: PendingPrompt[],
  { atEnd, jumpToEnd, stay }: ConversationScroll,
  liveTurn: string | undefined,
  setUnfolded: Dispatch<SetStateAction<ReadonlySet<string>>>,
): SentNote {
  const [sent, flashSent] = useConfirmFlash();
  const shown = useRef(pending.length);
  useLayoutEffect(() => {
    const grew = pending.length > shown.current;
    shown.current = pending.length;
    if (!grew) return;
    if (!pending[pending.length - 1].stay || !stay()) return jumpToEnd();
    flashSent();
    if (liveTurn !== undefined) setUnfolded((was) => new Set([...was, liveTurn]));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the turn is the one going on as the prompt goes out
  }, [pending.length, jumpToEnd, stay]);
  useEffect(() => {
    if (atEnd) setUnfolded(NO_TURNS);
  }, [atEnd, setUnfolded]);
  if (pending.some((prompt) => prompt.stay && prompt.failed)) return "failed";
  return sent ? "sent" : null;
}
