import { useEffect, useRef, type RefObject } from "react";

// Whether the selection holds everything written in the field.
function coversAll(field: HTMLElement): boolean {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return false;
  const picked = sel.getRangeAt(0);
  if (!field.contains(picked.commonAncestorContainer)) return false;
  const rest = document.createRange();
  rest.setStart(field, 0);
  rest.setEnd(picked.startContainer, picked.startOffset);
  if (rest.toString().trim()) return false;
  rest.setStart(picked.endContainer, picked.endOffset);
  rest.setEnd(field, field.childNodes.length);
  return !rest.toString().trim();
}

// Typing or pasting over a whole prompt starts another one, though the field is
// never empty in between: `letGo` runs before the new words land. A prompt that
// was a saved draft must not be sent in that draft's place then, which would
// lose the draft.
export function useDraftReplaced(fieldRef: RefObject<HTMLElement | null>, letGo: () => void): void {
  const latest = useRef(letGo);
  latest.current = letGo;
  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    const onInput = (e: Event) => {
      if (e.type === "beforeinput" && !(e as InputEvent).inputType?.startsWith("insert")) return;
      if (coversAll(field)) latest.current();
    };
    field.addEventListener("beforeinput", onInput);
    field.addEventListener("paste", onInput);
    return () => {
      field.removeEventListener("beforeinput", onInput);
      field.removeEventListener("paste", onInput);
    };
  }, [fieldRef]);
}
