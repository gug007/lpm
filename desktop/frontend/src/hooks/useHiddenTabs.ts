import { type DependencyList, type RefObject, useCallback, useEffect, useLayoutEffect, useState } from "react";
import { hiddenTabs, NO_HIDDEN_TABS, sameHiddenTabs, stuckWidth, type HiddenTabs } from "./tabOverflow";

export const STRIP_TAB_ATTR = "data-strip-tab";
// On a group of tabs held in place once it reaches the strip's start.
export const HELD_TABS_ATTR = "data-held-tabs";

export const heldGroup = (strip: HTMLElement) => strip.querySelector<HTMLElement>(`[${HELD_TABS_ATTR}]`);

export interface StripEnds extends HiddenTabs {
  // Px of the strip's start that the tabs held there take up.
  inset: number;
}

// Which of a scrolling strip's tabs (marked with data-strip-tab) sit past its
// edges, re-read as it scrolls or as it, its tabs or their widths change.
export function useHiddenTabs(
  ref: RefObject<HTMLElement | null>,
  edges: { left: boolean; right: boolean },
  zone: number,
  deps: DependencyList,
): StripEnds {
  const [ends, setEnds] = useState<StripEnds>({ ...NO_HIDDEN_TABS, inset: 0 });
  const { left, right } = edges;

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const view = el.getBoundingClientRect();
    const group = heldGroup(el);
    const groupBox = group?.getBoundingClientRect();
    const inset = groupBox ? stuckWidth(groupBox.left - view.left, groupBox.width, zone) : 0;
    const tabs = Array.from(el.querySelectorAll<HTMLElement>(`[${STRIP_TAB_ATTR}]`), (tab) => {
      const box = tab.getBoundingClientRect();
      return { key: tab.getAttribute(STRIP_TAB_ATTR)!, left: box.left, right: box.right, held: group?.contains(tab) };
    });
    const hidden = hiddenTabs({ left: view.left + inset, right: view.right }, tabs, { left, right }, zone);
    setEnds((prev) => (prev.inset === inset && sameHiddenTabs(prev, hidden) ? prev : { ...hidden, inset }));
  }, [ref, left, right, zone]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => {
      el.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [ref, measure]);

  useLayoutEffect(() => {
    measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure, ...deps]);

  return ends;
}
