import { useEffect, useState, type RefObject } from "react";
import { copyableSelection } from "../copyableText";

/** Words selected in one answer. */
export interface AnswerSelection {
  /** The entry they're in. */
  at: string;
  text: string;
  range: Range;
}

const answerOf = (node: Node) =>
  (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>("[data-answer]") ?? null;

function selectedRange(): Range | null {
  const selection = document.getSelection();
  return selection && !selection.isCollapsed && selection.rangeCount > 0 ? selection.getRangeAt(0).cloneRange() : null;
}

const sameSpan = (a: Range, b: Range) =>
  a.startContainer === b.startContainer &&
  a.startOffset === b.startOffset &&
  a.endContainer === b.endContainer &&
  a.endOffset === b.endOffset;

// What's selected, when it's all in one answer in `scroller`. A triple-click on
// an answer's last words ends past them, on nothing, so it counts as theirs.
function readSelection(scroller: HTMLElement, range: Range): AnswerSelection | null {
  const answer = answerOf(range.startContainer);
  const at = answer?.closest<HTMLElement>("[data-entry]")?.dataset.entry;
  if (!answer || !at || !scroller.contains(answer)) return null;
  if (!answer.contains(range.endContainer)) {
    const past = range.cloneRange();
    past.setStartAfter(answer);
    if (past.toString().trim()) return null;
    range.setEnd(answer, answer.childNodes.length);
  }
  const text = copyableSelection(answer);
  return text ? { at, text, range } : null;
}

// The words the reader has selected in an answer, once the pointer that selects
// them is let go, and null as soon as they press somewhere again. Pressing in
// `bar`, what's offered for the words, leaves them be. A press that selects
// nothing new puts it away for good: one on blank space leaves the words
// selected, and a right-click has a menu of its own.
export function useAnswerSelection(
  scroller: RefObject<HTMLElement | null>,
  bar: RefObject<HTMLElement | null>,
  active: boolean,
): AnswerSelection | null {
  const [selected, setSelected] = useState<AnswerSelection | null>(null);
  useEffect(() => {
    if (!active) return;
    let pressed = false;
    let left: Range | null = null;
    let frame = 0;
    const read = () => {
      const range = selectedRange();
      const fresh = scroller.current && range && !(left && sameSpan(left, range));
      setSelected(fresh ? readSelection(scroller.current!, range) : null);
    };
    const inBar = (event: Event) => event.target instanceof Node && !!bar.current?.contains(event.target);
    const onDown = (event: PointerEvent) => {
      if (inBar(event)) return;
      pressed = true;
      left = selectedRange();
      setSelected(null);
    };
    // A click on the selection lets it go only after the pointer is up.
    const onUp = () => {
      if (!pressed) return;
      pressed = false;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    };
    const onSelection = () => {
      if (!pressed) read();
    };
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    document.addEventListener("selectionchange", onSelection);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.removeEventListener("selectionchange", onSelection);
      setSelected(null);
    };
  }, [scroller, bar, active]);
  return selected;
}
