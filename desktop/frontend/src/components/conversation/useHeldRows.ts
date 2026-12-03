import { useEffect, useState, type RefObject } from "react";

/** A row by its id, or the first or last of the list. */
export type HeldEnd = { row: string } | "first" | "last";

/** The rows from one end to the other, both in. */
export type HeldSpan = readonly [HeldEnd, HeldEnd];

// Where `node` is against the rows in `list`: in one of them, or before or
// after them all.
function endOf(node: Node, list: HTMLElement): HeldEnd {
  const row = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>("[data-row]");
  if (row?.dataset.row !== undefined && list.contains(row)) return { row: row.dataset.row };
  return list.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_PRECEDING ? "first" : "last";
}

function selected(list: HTMLElement): HeldSpan | null {
  const selection = document.getSelection();
  if (!selection || selection.isCollapsed || !selection.anchorNode || !selection.focusNode) return null;
  const from = endOf(selection.anchorNode, list);
  const to = endOf(selection.focusNode, list);
  // Both before the rows, or both after them: it runs over none.
  if (from === to && typeof from === "string") return null;
  return [from, to];
}

// The rows the reader's selection runs over and the row holding the focus,
// which stay drawn while they're out of view: what's selected can still be
// copied, and the focus isn't dropped.
export function useHeldRows(list: RefObject<HTMLElement | null>): HeldSpan[] {
  const [held, setHeld] = useState<HeldSpan[]>([]);
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const update = (focused: EventTarget | null) => {
      const spans: HeldSpan[] = [];
      const selection = selected(el);
      if (selection) spans.push(selection);
      if (focused instanceof Node && el.contains(focused)) {
        const end = endOf(focused, el);
        spans.push([end, end]);
      }
      setHeld((was) => (JSON.stringify(was) === JSON.stringify(spans) ? was : spans));
    };
    const onSelection = () => update(document.activeElement);
    const onFocusIn = () => update(document.activeElement);
    const onFocusOut = (event: FocusEvent) => update(event.relatedTarget);
    document.addEventListener("selectionchange", onSelection);
    el.addEventListener("focusin", onFocusIn);
    el.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("selectionchange", onSelection);
      el.removeEventListener("focusin", onFocusIn);
      el.removeEventListener("focusout", onFocusOut);
    };
  }, [list]);
  return held;
}
