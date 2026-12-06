"use client";

import { useEffect, useState, type RefObject } from "react";

export type OnScreen = {
  // Enough of the frame to follow the tour in, from the window's header down.
  // It holds until the frame has left the screen entirely.
  seen: boolean;
  // Most of the frame. It holds until under 40% of it is left.
  parked: boolean;
};

const OFF: OnScreen = { seen: false, parked: false };

// How much of the frame the visitor has in view. Each share is checked a hair
// under the threshold that reports it: the ratio a crossing reports is the
// threshold itself, and floating point does not always agree.
export function useOnScreen(ref: RefObject<HTMLElement | null>): OnScreen {
  const [share, setShare] = useState(OFF);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const ratio = entry.isIntersecting ? entry.intersectionRatio : 0;
          const seen = ratio >= 0.35;
          const parked = ratio >= 0.8;
          setShare((was) =>
            was.seen === seen && was.parked === parked ? was : { seen, parked },
          );
        }
      },
      { threshold: [0, 0.4, 0.85] },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return share;
}
