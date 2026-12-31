import { useLayoutEffect, useRef, type CSSProperties, type RefObject } from "react";
import { previewDictation } from "../../dictation/insert";
import { useDictationStore } from "../../store/dictation";

interface DictationLiveWordsProps {
  editorRef: RefObject<HTMLElement | null>;
  // The editor's own type and spacing, so its text doesn't move.
  className: string;
  style: CSSProperties;
}

// The prompt as it will read with the words heard so far at the caret, greyed
// out, drawn over the editor they'll land in. Only a picture: the editor, its
// draft and its undo never hold them.
export function DictationLiveWords({ editorRef, className, style }: DictationLiveWordsProps) {
  const words = useDictationStore((s) => s.partial);
  const target = useDictationStore((s) => s.target);
  const viewRef = useRef<HTMLDivElement>(null);
  // Where the newest words last put the view; scrolled elsewhere it stays there.
  const followed = useRef<number | null>(null);

  useLayoutEffect(() => {
    const editor = editorRef.current;
    const view = viewRef.current;
    if (!editor || !view || !target) return;
    const draw = () => {
      const at = view.scrollTop;
      const following = followed.current === null || Math.abs(at - followed.current) < 2;
      const spoken = document.createElement("span");
      spoken.className = "text-[var(--composer-fg-muted)]";
      view.replaceChildren(...previewDictation(editor, target, words, spoken));
      if (!following) {
        view.scrollTop = at;
        return;
      }
      const below = spoken.getBoundingClientRect().bottom - view.getBoundingClientRect().bottom;
      const pad = parseFloat(getComputedStyle(view).paddingBottom) || 0;
      view.scrollTop += below + pad;
      followed.current = view.scrollTop;
    };
    draw();
    editor.addEventListener("input", draw);
    document.addEventListener("selectionchange", draw);
    return () => {
      editor.removeEventListener("input", draw);
      document.removeEventListener("selectionchange", draw);
    };
  }, [editorRef, target, words]);

  return (
    <div
      ref={viewRef}
      aria-hidden
      data-live-words
      onMouseDown={(e) => e.preventDefault()}
      style={style}
      className={className}
    />
  );
}
