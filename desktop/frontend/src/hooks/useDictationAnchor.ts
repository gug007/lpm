import { useLayoutEffect, type RefObject } from "react";

const GAP = 10;
const MARGIN = 8;
const RESTING_MS = 300;

// Keeps the dictation recorder floating centered just above the composer it
// types into — below it when there's no room above — following it as panes
// resize or scroll. With no field to follow it sits at the window's foot.
// A notice, which can stay up for long, is followed at a slower pace than a take.
export function useDictationAnchor(ref: RefObject<HTMLElement | null>, target: HTMLElement | null, taking: boolean) {
  useLayoutEffect(() => {
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let last = "";
    const place = () => {
      const el = ref.current;
      if (el) {
        const anchor = target?.isConnected
          ? (target.closest<HTMLElement>("[data-composer-box]") ?? target)
          : null;
        const rect = anchor?.getBoundingClientRect();
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        let center = window.innerWidth / 2;
        let top = window.innerHeight - h - 24;
        if (rect && rect.width > 0) {
          center = rect.left + rect.width / 2;
          top = rect.top - h - GAP;
          if (top < MARGIN) top = Math.min(rect.bottom + GAP, window.innerHeight - h - MARGIN);
        }
        const left = Math.min(Math.max(center - w / 2, MARGIN), window.innerWidth - w - MARGIN);
        const next = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
        if (next !== last) {
          el.style.transform = next;
          last = next;
        }
      }
      if (taking) frame = requestAnimationFrame(place);
      else if (!document.hidden) timer = setTimeout(place, RESTING_MS);
    };
    const backInView = () => {
      if (taking || document.hidden) return;
      clearTimeout(timer);
      place();
    };
    place();
    document.addEventListener("visibilitychange", backInView);
    return () => {
      document.removeEventListener("visibilitychange", backInView);
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [ref, target, taking]);
}
