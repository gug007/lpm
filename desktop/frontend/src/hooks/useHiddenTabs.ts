import { type DependencyList, type RefObject, useCallback, useEffect, useLayoutEffect, useState } from "react";
import { hiddenTabs, NO_HIDDEN_TABS, sameHiddenTabs, type HiddenTabs } from "./tabOverflow";

export const STRIP_TAB_ATTR = "data-strip-tab";
// On a group of tabs held in place at the strip's start.
export const HELD_TABS_ATTR = "data-held-tabs";

// Which of a scrolling strip's tabs (marked with data-strip-tab) sit past its
// edges, re-read as it scrolls, resizes or its tabs change. The first `held` px
// belong to the tabs that stay in place, which are never hidden.
export function useHiddenTabs(
  ref: RefObject<HTMLElement | null>,
  edges: { left: boolean; right: boolean },
  zone: number,
  held: number,
  deps: DependencyList,
): HiddenTabs {
  const [hidden, setHidden] = useState<HiddenTabs>(NO_HIDDEN_TABS);
  const { left, right } = edges;

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const view = el.getBoundingClientRect();
    const scrolling = `[${STRIP_TAB_ATTR}]:not([${HELD_TABS_ATTR}] *)`;
    const tabs = Array.from(el.querySelectorAll<HTMLElement>(scrolling), (tab) => {
      const box = tab.getBoundingClientRect();
      return { key: tab.getAttribute(STRIP_TAB_ATTR)!, left: box.left, right: box.right };
    });
    const next = hiddenTabs({ left: view.left + held, right: view.right }, tabs, { left, right }, zone);
    setHidden((prev) => (sameHiddenTabs(prev, next) ? prev : next));
  }, [ref, left, right, zone, held]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [ref, measure]);

  useLayoutEffect(() => {
    measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure, ...deps]);

  return hidden;
}
