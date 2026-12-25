import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

// The input's height in px before a longer prompt scrolls inside it.
export const COMPOSER_MAX_HEIGHT = 200;
// Terminal left in view above an input opened tall in a short pane.
const KEEP_ABOVE = 90;

export interface ComposerExpand {
  // Longer than the input shows at its usual height.
  tall: boolean;
  expanded: boolean;
  maxHeight: number;
  toggle: () => void;
  collapse: () => void;
  // Looks at the field again, once however often it's asked before a frame.
  measure: () => void;
}

// The input opened to about half the window for a prompt too long for it. A
// prompt that gets short again, or is sent, makes it small again.
export function useComposerExpand(editorRef: RefObject<HTMLElement | null>): ComposerExpand {
  const [tall, setTall] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const frame = useRef(0);

  const measure = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const editor = editorRef.current;
      if (!editor || editor.offsetParent === null) return;
      const long = editor.scrollHeight > COMPOSER_MAX_HEIGHT;
      setTall(long);
      if (!long) setExpanded(null);
    });
  }, [editorRef]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const observer = new ResizeObserver(measure);
    observer.observe(editor);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [editorRef, measure]);

  const open = expanded !== null;
  useEffect(() => {
    if (!open) return;
    const refit = () => setExpanded(roomFor(editorRef.current));
    window.addEventListener("resize", refit);
    return () => window.removeEventListener("resize", refit);
  }, [open, editorRef]);

  return {
    tall,
    expanded: open,
    maxHeight: expanded ?? COMPOSER_MAX_HEIGHT,
    toggle: useCallback(() => setExpanded((now) => (now === null ? roomFor(editorRef.current) : null)), [editorRef]),
    collapse: useCallback(() => setExpanded(null), []),
    measure,
  };
}

function roomFor(editor: HTMLElement | null): number {
  const half = Math.round(window.innerHeight / 2);
  const pane = editor?.closest("[data-terminal-pane]")?.clientHeight;
  return Math.max(COMPOSER_MAX_HEIGHT, pane ? Math.min(half, pane - KEEP_ABOVE) : half);
}
