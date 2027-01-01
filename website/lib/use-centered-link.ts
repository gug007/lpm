"use client";

import { useEffect, type RefObject } from "react";
import { offCenter } from "./off-center";

// Keeps the current link of a row that scrolls sideways in the row's middle.
export function useCenteredLink(scrollerRef: RefObject<HTMLElement | null>, active: string | null) {
  useEffect(() => {
    const scroller = scrollerRef.current;
    const link = active ? scroller?.querySelector("[aria-current]") : null;
    if (!scroller || !link) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollBy({
      left: offCenter(scroller, link).x,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [scrollerRef, active]);
}
