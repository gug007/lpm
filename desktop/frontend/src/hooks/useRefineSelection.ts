import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { selectionInSerialized, serializeEditor } from "../components/composerEditor";
import { promptPart, wordCount, type PromptPart } from "../composerPart";
import { canHighlight } from "../conversation/findHighlights";

const MARK = "composer-refine";
let mark: Highlight | null = null;

function paint(range: Range | null): void {
  if (!canHighlight()) return;
  mark ??= new Highlight();
  mark.clear();
  if (range) mark.add(range);
  if (CSS.highlights.get(MARK) !== mark) CSS.highlights.set(MARK, mark);
}

export interface RefineSelection {
  /** How many words the open menu works on; 0 for the whole prompt. */
  words: number;
  /** Holds on to the selected words, which opening the menu's own field takes the selection from. */
  hold: () => void;
  release: () => void;
}

// The words selected in the prompt box while the Refine menu is open. They stay
// marked under it, and `part` is what an action picked in it rewrites.
export function useRefineSelection(editorRef: RefObject<HTMLElement | null>) {
  const [words, setWords] = useState(0);
  const held = useRef<PromptPart | null>(null);

  const hold = useCallback(() => {
    const editor = editorRef.current;
    const at = editor && selectionInSerialized(editor);
    held.current = at ? promptPart(serializeEditor(editor), at.start, at.end) : null;
    setWords(held.current ? wordCount(held.current.text) : 0);
    paint(held.current && at ? at.range.cloneRange() : null);
  }, [editorRef]);

  const release = useCallback(() => {
    if (!held.current) return;
    held.current = null;
    setWords(0);
    paint(null);
  }, []);

  useEffect(() => release, [release]);

  const part = useCallback(() => held.current, []);
  return { words, hold, release, part };
}
