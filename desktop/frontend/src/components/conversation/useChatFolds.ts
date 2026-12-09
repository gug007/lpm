import { useLayoutEffect, useMemo, useRef } from "react";
import type { ConversationItem } from "../../conversation/types";
import { useKeyboardShortcut } from "../../hooks/useKeyboardShortcut";
import { COLLAPSE_CHAT_CHORD, type KeptFolds } from "./keptFolds";

// The chat's folds shut all at once: on the reader's chord, and when a new
// prompt starts a turn, so what was opened to read the turns before it doesn't
// push the new one down. What's opened in the turn going on stays open.
export function useChatFolds(kept: KeptFolds, items: ConversationItem[], keys: boolean): void {
  useKeyboardShortcut(COLLAPSE_CHAT_CHORD, () => kept.shut(), keys);
  const newest = useMemo(() => items.findLast((item) => item.kind === "prompt")?.id, [items]);
  const seen = useRef(newest);
  useLayoutEffect(() => {
    const was = seen.current;
    seen.current = newest;
    if (was !== undefined && newest !== undefined && was !== newest) kept.shut();
  }, [kept, newest]);
}
