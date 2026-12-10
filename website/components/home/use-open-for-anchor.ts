"use client";

import { useEffect, useRef, type RefObject } from "react";
import { flushSync } from "react-dom";

function targetIn(region: HTMLElement, hash: string): HTMLElement | null {
  let id: string;
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch {
    return null;
  }
  const target = id ? document.getElementById(id) : null;
  return target && region.contains(target) ? target : null;
}

// A folded region still has to answer links into it: "/#download" from the
// nav or another page, a hash typed in the address bar, and in-page anchors.
// A click opens it synchronously, before the browser (or the link's own
// handler) scrolls; a hash that's already in the URL opens it, then scrolls
// to its target once that's laid out.
export function useOpenForAnchor(
  regionRef: RefObject<HTMLElement | null>,
  open: boolean,
  setOpen: (open: boolean) => void,
) {
  const pending = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open || !pending.current) return;
    pending.current.scrollIntoView();
    pending.current = null;
  }, [open]);

  useEffect(() => {
    const region = regionRef.current;
    if (open || !region) return;

    const openForHash = () => {
      const target = targetIn(region, window.location.hash);
      if (!target) return;
      pending.current = target;
      setOpen(true);
    };

    const openForLink = (event: MouseEvent) => {
      const link =
        event.target instanceof Element
          ? event.target.closest("a[href*='#']")
          : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      if (
        link.origin !== window.location.origin ||
        link.pathname !== window.location.pathname
      ) {
        return;
      }
      if (targetIn(region, link.hash)) flushSync(() => setOpen(true));
    };

    openForHash();
    window.addEventListener("hashchange", openForHash);
    window.addEventListener("click", openForLink, true);
    return () => {
      window.removeEventListener("hashchange", openForHash);
      window.removeEventListener("click", openForLink, true);
    };
  }, [regionRef, open, setOpen]);
}
