import { useCallback, useMemo, useState, type RefObject } from "react";
import { useKeyboardShortcut } from "../../hooks/useKeyboardShortcut";
import { isMac } from "../../platform";
import { inTextScope } from "../../shortcutScope";
import { blockingDialogOpen } from "../ui/blockingDialog";
import type { ConversationRowsPlace } from "./ConversationRows";
import { useConversationFind } from "./useConversationFind";

// Another field keeps its ⌘F, and on a Mac the message box its ⌃F, which moves
// the caret.
function leftToField(event: KeyboardEvent): boolean {
  if (!inTextScope(event.target)) return false;
  const box = event.target instanceof Element && event.target.closest("[data-composer-box]");
  return !box || (isMac && !event.metaKey);
}

// ⌘F finds in the chat, not in the terminal under it. Each press lands in the
// find field again, as `focusKey` changes.
export function useChatFind(
  scroller: RefObject<HTMLDivElement | null>,
  rows: unknown,
  place: RefObject<ConversationRowsPlace | null>,
  leaveEnd: () => void,
  enabled: boolean,
) {
  const findPlace = useMemo(
    () => ({
      hold: (y?: number) => place.current?.hold(y),
      letGo: () => place.current?.letGo(),
      // Told where it is, the list doesn't go back as it measures rows just drawn.
      moved: () => {
        if (scroller.current) place.current?.toOffset(scroller.current.scrollTop);
        leaveEnd();
      },
    }),
    [scroller, place, leaveEnd],
  );
  const find = useConversationFind(scroller, rows, findPlace);
  const [focusKey, setFocusKey] = useState(0);
  const focusField = useCallback(() => setFocusKey((n) => n + 1), []);
  useKeyboardShortcut(
    { key: "f", meta: true, shift: false, preventDefault: false },
    (event) => {
      if (leftToField(event) || blockingDialogOpen()) return;
      event.preventDefault();
      event.stopPropagation();
      find.show();
      focusField();
    },
    enabled,
    true,
  );
  return { find, focusKey, focusField };
}
