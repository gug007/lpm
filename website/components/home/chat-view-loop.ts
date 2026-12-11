"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";
import { RIPPLE_MS, TIMELINE, type Frame } from "@/components/home/chat-view-timeline";
import { useOnScreen } from "@/components/home/use-on-screen";
import { useReducedMotion } from "@/lib/use-reduced-motion";

const { times, frames, starts, stills, stepMs, end } = TIMELINE;
const LAST_STEP = starts.length - 1;

export type ChatViewLoop = {
  frame: Frame;
  // The click whose ring is still spreading, if any.
  ripple: number | null;
  instant: boolean;
  step: number;
  // Changes whenever a step starts over, so its progress bar does too.
  round: number;
  fillMs: number | null;
  fillRunning: boolean;
  reduced: boolean;
  paused: boolean;
  togglePaused: () => void;
  showStep: (step: number) => void;
};

// Plays the story while the window is on screen. Off screen it stands still
// and starts over on the way back; paused it holds its frame, and a step picked
// while paused is shown at its key moment. Under reduced motion nothing moves:
// each step is a still, the last one first.
export function useChatViewLoop(ref: RefObject<HTMLElement | null>): ChatViewLoop {
  const reduced = useReducedMotion();
  const { seen } = useOnScreen(ref);
  const [paused, setPaused] = useState(false);
  const [at, setAt] = useState({ index: 0, round: 0 });
  const [still, setStill] = useState<number | null>(null);
  const [wasSeen, setWasSeen] = useState(seen);

  if (seen !== wasSeen) {
    setWasSeen(seen);
    if (!seen && !paused && at.index !== 0) setAt({ index: 0, round: at.round + 1 });
  }

  const running = seen && !paused && !reduced && still === null;

  useEffect(() => {
    if (!running) return;
    const next = at.index + 1 < frames.length ? at.index + 1 : 0;
    const wait = next === 0 ? end - times[at.index] : times[next] - times[at.index];
    const timer = setTimeout(
      () => setAt((was) => (next === 0 ? { index: 0, round: was.round + 1 } : { ...was, index: next })),
      wait,
    );
    return () => clearTimeout(timer);
  }, [running, at]);

  const showStep = useCallback(
    (step: number) => {
      if (reduced || paused) {
        setStill(step);
        return;
      }
      setAt((was) => ({ index: starts[step], round: was.round + 1 }));
    },
    [reduced, paused],
  );

  const shownStill = reduced ? (still ?? LAST_STEP) : still;
  const index = shownStill === null ? at.index : stills[shownStill];
  const frame = frames[index];

  return {
    frame,
    ripple:
      shownStill === null && frame.click >= 0 && times[index] - times[frame.click] < RIPPLE_MS
        ? frame.click
        : null,
    instant: reduced || frame.snap,
    step: frame.step,
    round: at.round,
    fillMs: shownStill === null ? stepMs[frame.step] : null,
    fillRunning: running,
    reduced,
    paused,
    togglePaused: () => {
      if (paused && still !== null) {
        setAt({ index: starts[still], round: at.round + 1 });
        setStill(null);
      }
      setPaused(!paused);
    },
    showStep,
  };
}
