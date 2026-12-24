import { useEffect, useRef, useState, type RefObject } from "react";
import { EDGE_AGENT_ATTR, agentsOutOfView, type AgentsOutOfView } from "../sidebarAgentEdges";
import { asksOutOfView, type AsksOutOfView, type SidebarAsk } from "../sidebarAskDock";

export interface OutOfView extends AgentsOutOfView {
  asks: AsksOutOfView;
}

const NONE: OutOfView = { above: [], below: [], width: 0, asks: { above: [], below: [] } };

const sameEnds = (a: Record<"above" | "below", string[]>, b: Record<"above" | "below", string[]>) =>
  a.above.join() === b.above.join() && a.below.join() === b.below.join();

const same = (a: OutOfView, b: OutOfView) => a.width === b.width && sameEnds(a, b) && sameEnds(a.asks, b.asks);

/** Follows which agents, and which of `asks`, sit past the ends of a scrolling
 *  list. It only measures after something moved, at most once a frame, so an
 *  idle list costs nothing. */
export function useAgentsOutOfView(listRef: RefObject<HTMLElement | null>, asks: readonly SidebarAsk[]): OutOfView {
  const [edges, setEdges] = useState(NONE);
  const latest = useRef(asks);
  const remeasure = useRef(() => {});

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const next = { ...agentsOutOfView(list), asks: asksOutOfView(list, latest.current) };
      setEdges((prev) => (same(prev, next) ? prev : next));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    remeasure.current = schedule;
    schedule();
    list.addEventListener("scroll", schedule, { passive: true });
    const resize = new ResizeObserver(schedule);
    resize.observe(list);
    const rows = new MutationObserver(schedule);
    rows.observe(list, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [EDGE_AGENT_ATTR],
    });
    return () => {
      remeasure.current = () => {};
      cancelAnimationFrame(frame);
      list.removeEventListener("scroll", schedule);
      resize.disconnect();
      rows.disconnect();
    };
  }, [listRef]);

  useEffect(() => {
    latest.current = asks;
    remeasure.current();
  }, [asks]);

  return edges;
}
