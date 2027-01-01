"use client";

import { useEffect, useState, type RefObject } from "react";
import { useOnScreen } from "@/components/home/use-on-screen";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { FRAMES, STEP_FRAMES, STILL, WAITS, type Frame } from "./host-relay-data";

type HostRelayStory = {
  frame: Frame;
  seen: boolean;
  held: boolean;
  toggle: () => void;
  pick: (step: number) => void;
};

// Plays the story only while the figure is on screen, and starts over from the
// top on the way back. A picked step stays until the visitor plays on, and with
// reduced motion the story waits for them to start it.
export function useHostRelay(ref: RefObject<HTMLElement | null>): HostRelayStory {
  const reduced = useReducedMotion();
  const { seen } = useOnScreen(ref);
  const [picked, setPicked] = useState<number | null>(null);
  const [choice, setChoice] = useState<"play" | "hold" | null>(null);
  const held = choice ? choice === "hold" : reduced;
  const index = picked ?? (reduced ? STILL : 0);

  if (!seen && !held && picked !== null) setPicked(null);

  useEffect(() => {
    if (!seen || held) return;
    const next = (index + 1) % FRAMES.length;
    const timer = setTimeout(() => setPicked(next), WAITS[next]);
    return () => clearTimeout(timer);
  }, [seen, held, index]);

  return {
    frame: FRAMES[index],
    seen,
    held,
    toggle: () => setChoice(held ? "play" : "hold"),
    pick: (step) => {
      setPicked(STEP_FRAMES[step]);
      setChoice("hold");
    },
  };
}
