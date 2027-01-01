import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useKeyboardShortcut } from "../../hooks/useKeyboardShortcut";
import type { FindRequest } from "../terminal/TerminalSearchBar";
import { blockingDialogOpen } from "../ui/blockingDialog";
import { PageFinder, type PageSearch } from "./pageFinder";

const FIND = { key: "f", meta: true, shift: false, whileTyping: false, preventDefault: false };

// One line of what's selected on the page, to look for.
function selectedIn(page: HTMLElement | null): string {
  const selection = window.getSelection();
  if (!page || !selection?.anchorNode || !page.contains(selection.anchorNode)) return "";
  const text = selection.toString().trim();
  return /[\r\n]/.test(text) ? "" : text;
}

/** ⌘F in a rendered page, while it's the one `listening`. `onLeave` gets what was
 *  being looked for when the page goes with its bar still open. */
export function usePageFind(
  page: RefObject<HTMLDivElement | null>,
  listening: boolean,
  onLeave: (search: PageSearch) => void,
) {
  const [finder] = useState(() => new PageFinder(() => page.current));
  const [request, setRequest] = useState<FindRequest | null>(null);
  const open = request !== null;

  useKeyboardShortcut(
    FIND,
    (event) => {
      if (blockingDialogOpen() && !page.current?.closest('[aria-modal="true"]')) return;
      event.preventDefault();
      event.stopPropagation();
      const seed = selectedIn(page.current);
      setRequest((was) => ({ n: (was?.n ?? 0) + 1, seed }));
    },
    listening,
    true,
  );

  const close = useCallback(() => {
    finder.clear();
    setRequest(null);
    page.current?.focus({ preventScroll: true });
  }, [finder, page]);

  // A change on disk, a code block getting its colors, a picture coming in.
  useEffect(() => {
    const el = page.current;
    if (!open || !el) return;
    let frame = 0;
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => finder.again());
    });
    observer.observe(el, { childList: true, characterData: true, subtree: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [open, finder, page]);

  const leave = useRef(onLeave);
  leave.current = onLeave;
  useLayoutEffect(
    () => () => {
      if (finder.asked) leave.current(finder.asked);
      finder.clear();
    },
    [finder],
  );

  return { finder, request, close };
}
