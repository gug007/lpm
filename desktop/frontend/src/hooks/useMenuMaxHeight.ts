import { useLayoutEffect, useRef, useState, type RefObject } from "react";

const VIEWPORT_MARGIN = 12;
const MIN_HEIGHT = 120;

// The part of the window a menu drawn inside `el`'s parents can be seen in: a
// scrolling dialog cuts it off before the window does.
function visibleSpan(el: HTMLElement): { top: number; bottom: number } {
  let top = 0;
  let bottom = window.innerHeight;
  for (let box = el.parentElement; box; box = box.parentElement) {
    if (!/auto|scroll|hidden|clip/.test(getComputedStyle(box).overflowY)) continue;
    const rect = box.getBoundingClientRect();
    top = Math.max(top, rect.top);
    bottom = Math.min(bottom, rect.bottom);
  }
  return { top, bottom };
}

export function useMenuMaxHeight<T extends HTMLElement = HTMLElement>(
  placement: "up" | "down",
): { ref: RefObject<T | null>; maxHeight?: number } {
  const ref = useRef<T>(null);
  const [maxHeight, setMaxHeight] = useState<number>();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const span = visibleSpan(el);
      const room = placement === "up" ? rect.bottom - span.top : span.bottom - rect.top;
      const available = room - VIEWPORT_MARGIN;
      setMaxHeight(Math.max(MIN_HEIGHT, Math.floor(available)));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [placement]);

  return { ref, maxHeight };
}
