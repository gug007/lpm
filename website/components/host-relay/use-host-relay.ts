"use client";

import { useEffect, useState, type RefObject } from "react";
import { useOnScreen } from "@/components/home/use-on-screen";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { FRAMES, STILL, WAITS, type Frame } from "./host-relay-data";

// Plays the story only while the figure is on screen, and starts over from the
// top on the way back.
export function useHostRelay(ref: RefObject<HTMLElement | null>): { frame: Frame; seen: boolean } {
  const reduced = useReducedMotion();
  const { seen } = useOnScreen(ref);
  const [index, setIndex] = useState(0);

  if (!seen && index !== 0) setIndex(0);

  useEffect(() => {
    if (!seen || reduced) return;
    const next = (index + 1) % FRAMES.length;
    const timer = setTimeout(() => setIndex(next), WAITS[next]);
    return () => clearTimeout(timer);
  }, [seen, reduced, index]);

  return { frame: reduced ? STILL : FRAMES[index], seen };
}
