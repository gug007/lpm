import { useEffect, useMemo, useSyncExternalStore, type RefObject } from "react";
import { chatViewOf, useChatView } from "../../conversation/chatView";
import type { ConversationRow } from "../../conversation/rows";
import { viewRows } from "../../conversation/viewRows";
import { useSettingsStore, type ChatView } from "../../store/settings";
import type { ConversationRowsPlace } from "./ConversationRows";
import type { KeptFolds } from "./keptFolds";

// The rows the reader's view of the chat draws out of all of its `rows`. Find
// looks through the work the focus view leaves out too, so it shows meanwhile.
export function useChatRows(
  rows: ConversationRow[],
  kept: KeptFolds,
  searching: boolean,
): { view: ChatView; shown: ConversationRow[] } {
  const picked = useChatView();
  const view = searching && picked === "focus" ? "normal" : picked;
  const works = useSyncExternalStore(kept.subscribe, () => (view === "normal" ? 0 : kept.works));
  const shown = useMemo(
    () => viewRows(rows, view, (id) => kept.get(id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `works` says when what's kept changed
    [rows, view, kept, works],
  );
  return { view, shown };
}

// Another view picked, here or in another pane: it draws every fold its own
// way, and the reader stays where they were.
export function useChatViewPicked(kept: KeptFolds, place: RefObject<ConversationRowsPlace | null>): void {
  useEffect(
    () =>
      useSettingsStore.subscribe((now, was) => {
        if (chatViewOf(now) === chatViewOf(was)) return;
        place.current?.hold();
        kept.reset();
      }),
    [kept, place],
  );
}
