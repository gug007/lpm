import { type DependencyList, type RefObject, useCallback, useEffect, useRef } from "react";
import { computeScrollIntoViewLeft } from "./scrollIntoViewX";
import { heldGroup } from "./useHiddenTabs";

const activeTab = (strip: HTMLElement) => strip.querySelector<HTMLElement>("[data-active-tab]");

// Scrolls a strip until a tab is in view, clear of `margin` px at each edge and
// of the tabs held in place at its start. The active tab is brought into view
// by itself when `deps` change and when the strip gets narrower, and stays there
// as the tabs around it get wider (a service's port, an agent's new name),
// unless the strip was scrolled away from it by hand.
export function useStripTabScroll(
  stripRef: RefObject<HTMLElement | null>,
  margin: number,
  deps: DependencyList,
) {
  // The scroll position that shows the tab, or null when it is in view.
  const scrollFor = useCallback(
    (tab: HTMLElement): number | null => {
      const strip = stripRef.current;
      if (!strip) return null;
      const view = strip.getBoundingClientRect();
      const box = tab.getBoundingClientRect();
      const group = heldGroup(strip);
      // The group stops at the strip's start, so a tab in it is only ever past the end.
      if (group?.contains(tab) && box.right <= view.right - margin) return null;
      const passesUnder = group?.compareDocumentPosition(tab) === Node.DOCUMENT_POSITION_FOLLOWING;
      return computeScrollIntoViewLeft({
        scrollLeft: strip.scrollLeft,
        scrollWidth: strip.scrollWidth,
        clientWidth: strip.clientWidth,
        elementLeft: box.left - view.left + strip.scrollLeft,
        elementWidth: box.width,
        margin,
        held: passesUnder ? group.offsetWidth : 0,
      });
    },
    [stripRef, margin],
  );

  const scrollTabIntoView = useCallback(
    (tab: HTMLElement | null, behavior: ScrollBehavior = "smooth") => {
      const left = tab && scrollFor(tab);
      if (left !== null) stripRef.current?.scrollTo({ left, behavior });
    },
    [stripRef, scrollFor],
  );

  const following = useRef(true);
  const byHand = useRef(false);

  useEffect(() => {
    following.current = true;
    byHand.current = false;
    if (stripRef.current) scrollTabIntoView(activeTab(stripRef.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stripRef, scrollTabIntoView, ...deps]);

  useEffect(() => {
    const strip = stripRef.current;
    const row = strip?.firstElementChild;
    if (!strip || !row) return;
    const onWheel = () => {
      byHand.current = true;
    };
    const onScroll = () => {
      if (!byHand.current) return;
      const tab = activeTab(strip);
      following.current = !tab || scrollFor(tab) === null;
    };
    const observer = new ResizeObserver((entries) => {
      if (following.current || entries.some((e) => e.target === strip)) scrollTabIntoView(activeTab(strip), "instant");
    });
    observer.observe(strip);
    observer.observe(row);
    strip.addEventListener("wheel", onWheel, { passive: true });
    strip.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      strip.removeEventListener("wheel", onWheel);
      strip.removeEventListener("scroll", onScroll);
    };
  }, [stripRef, scrollFor, scrollTabIntoView]);

  return scrollTabIntoView;
}
