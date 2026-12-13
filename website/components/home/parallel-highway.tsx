"use client";

import { useRef, useState } from "react";
import { MotionToggle } from "@/components/home/paired-devices-pause";
import { HighwaySpeedup } from "@/components/home/parallel-highway-speedup";
import { HighwayTimeline, type HighwayLane } from "@/components/home/parallel-highway-timeline";
import { useOnScreen } from "@/components/home/use-on-screen";

const LANES: HighwayLane[] = [
  { color: "#e8603c", task: "Sign-in page" },
  { color: "#0d9488", task: "Cart bug" },
  { color: "#7c3aed", task: "Payments" },
];

// The idea behind duplicates, told as a road whose length is the clock: three
// tasks one after another take an hour and a half, three lanes take half an
// hour. The loop stands still off screen and when paused, and is not drawn
// moving at all under reduced motion.
export function ParallelHighway() {
  const figure = useRef<HTMLElement>(null);
  const { seen } = useOnScreen(figure);
  const [paused, setPaused] = useState(false);

  return (
    <section className="pb-16 sm:pb-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <header className="mb-8 flex flex-col items-center text-center sm:mb-10">
          <h2 className="text-balance text-sm font-semibold tracking-wide text-gray-600 sm:text-[15px] dark:text-gray-300">
            Run AI agents in parallel without overwriting one another
          </h2>
          <p className="mt-3 text-balance text-4xl leading-[1.02] font-extrabold tracking-[-0.04em] text-gray-900 sm:mt-3.5 sm:text-5xl lg:text-6xl dark:text-white">
            Duplicate your project.
            <br />
            <span className="text-[#2563eb] dark:text-[#60a5fa]">Multiply yourself.</span>
          </p>
          <p className="mt-4 max-w-[600px] text-pretty text-base leading-relaxed text-gray-500 sm:text-[17px] dark:text-gray-400">
            Each agent gets an lpm duplicate: a full copy of your project as it
            is right now, with the uncommitted edits, .env files and
            node_modules a Git worktree leaves behind. Stop waiting for one
            agent to finish and build several tasks at once.
          </p>
        </header>

        <figure ref={figure} data-hw-still={!seen || paused ? "" : undefined}>
          <figcaption className="sr-only">
            A timeline where the road is the clock. One agent at a time builds
            the sign-in page, then fixes the cart bug, then does payments, and
            is done at 1 hour 30 minutes. With lpm duplicates three agents
            drive all three tasks at once in their own lanes and are done at
            30 minutes, so you get back an hour.
          </figcaption>
          <HighwayTimeline lanes={LANES} />
        </figure>

        <div className="mt-5 flex items-center justify-center gap-4">
          <p className="text-pretty text-center text-sm text-gray-700 sm:text-[15px] dark:text-gray-300">
            <span className="font-semibold text-gray-900 dark:text-white">
              Open more lanes, finish sooner.
            </span>{" "}
            Each agent drives its own copy, so three tasks take the time of one.
          </p>
          <MotionToggle
            paused={paused}
            onToggle={() => setPaused((p) => !p)}
            className="shrink-0 motion-reduce:hidden"
          />
        </div>

        <HighwaySpeedup className="mt-6" />
      </div>
    </section>
  );
}
