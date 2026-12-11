"use client";

import { useCallback, useEffect, useRef, useState } from "react";

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

// A page's search box: opened by ⌘K, Ctrl K or /, or by the window event its
// buttons send, which can carry a first query.
export function useSearchDialog(openEvent: string) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const returnFocus = useRef<HTMLElement | null>(null);

  const show = useCallback((initial: string) => {
    returnFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuery(initial);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    returnFocus.current?.focus({ preventScroll: true });
  }, []);

  // Closes to go to a result, which takes the focus from here.
  const leave = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const onOpen = (event: Event) => show((event as CustomEvent<string>).detail ?? "");
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey) return;
      const palette = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey);
      const slash = event.key === "/" && !event.metaKey && !event.ctrlKey && !isTyping(event.target);
      if (!palette && !slash) return;
      event.preventDefault();
      show("");
    };
    window.addEventListener(openEvent, onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(openEvent, onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, [openEvent, show]);

  return { open, query, setQuery, close, leave };
}
