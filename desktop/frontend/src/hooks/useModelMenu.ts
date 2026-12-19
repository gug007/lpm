import { useCallback, useEffect, useId, useRef, useState, type MouseEvent } from "react";
import type { ModelOrder } from "../modelSwitchRecents";
import { useOverlay } from "../store/overlay";
import { useAnchoredPanel } from "./useAnchoredPanel";

const PANEL_WIDTH = 336;

// Keeps clicks from pulling focus off the composer editor; the caret stays put.
const keepEditorFocus = (e: MouseEvent) => e.preventDefault();

/** A composer's model menu apart from what a pick does: the panel above its
 *  button, the models in the order they had when it opened, the fold under
 *  "More models", and the row under the cursor kept on screen. */
export function useModelMenu(cursorModel: string, align: "left" | "right" = "right") {
  const [open, setOpen] = useState(false);
  // Fixed when the menu opens, so rows don't reshuffle under the pointer.
  const [order, setOrder] = useState<ModelOrder>({ top: [], rest: [] });
  const [showMore, setShowMore] = useState(false);
  // Enter only commits once the menu has actually been used. Opened by mouse
  // and left alone, it must not take an Enter the user meant for the prompt
  // they were writing.
  const used = useRef(false);
  const rowId = useId();
  const close = useCallback(() => setOpen(false), []);
  const anchored = useAnchoredPanel<HTMLDivElement, HTMLDivElement>({
    open,
    onClose: close,
    width: PANEL_WIDTH,
    side: "above",
    align,
    flip: true,
  });
  useOverlay(open);

  const show = (models: ModelOrder) => {
    used.current = false;
    setOrder(models);
    setShowMore(false);
    setOpen(true);
  };
  const unfold = useCallback(() => setShowMore(true), []);
  /** Unfolds the list when the cursor lands on a model folded away. */
  const reveal = useCallback(
    (model: string) => {
      if (order.rest.some((m) => m.value === model)) setShowMore(true);
    },
    [order.rest],
  );

  // Keep the keyboard cursor on screen once the list scrolls. Only once the menu
  // is in use: scrolling as it opens would fight a mouse user.
  const activeRowId = `${rowId}-model-${cursorModel}`;
  useEffect(() => {
    if (!open || !used.current) return;
    document.getElementById(activeRowId)?.scrollIntoView({ block: "nearest" });
  }, [open, activeRowId]);

  return { ...anchored, open, show, close, order, showMore, unfold, reveal, used, rowId, keepEditorFocus };
}
