import { useCallback, useEffect, useRef, type RefObject } from "react";
import { useKeyboardShortcut } from "../../hooks/useKeyboardShortcut";
import { usePaneFind } from "../../hooks/usePaneFind";
import type { InteractivePaneHandle } from "../InteractivePane";

// The Find bar over the quick terminal's one shell. ⌘F opens it from the input
// too, where the cursor is when the window drops down.
export function useQuickTerminalFind(
  terminalId: string | null,
  shown: boolean,
  pane: RefObject<InteractivePaneHandle | null>,
) {
  const { open, close, ...find } = usePaneFind({
    columnsOf: useCallback(() => (pane.current ? [pane.current] : []), [pane]),
    viewOf: useCallback((id: string) => id, []),
  });
  const active = terminalId !== null && find.paneId === terminalId;
  const cameFrom = useRef<HTMLElement | null>(null);

  useKeyboardShortcut({ key: "f", meta: true, shift: false, cmdOnly: true }, () => {
    if (!terminalId) return;
    if (!active) cameFrom.current = document.activeElement as HTMLElement | null;
    open(terminalId);
  });

  useEffect(() => {
    if (!shown) close();
  }, [shown, terminalId, close]);

  const closeBar = useCallback(() => {
    close();
    const back = cameFrom.current;
    if (back?.isConnected && back !== document.body) back.focus();
    else pane.current?.focus();
  }, [close, pane]);

  return { ...find, active, close: closeBar };
}
