"use client";

import { useEffect, useRef, useState } from "react";
import { MotionToggle } from "@/components/home/paired-devices-pause";
import { HighwaySlider } from "@/components/home/parallel-highway-slider";
import {
  DEFAULT_TASKS,
  PARALLEL_TIME,
  TASK_MINUTES,
  taskTimes,
} from "@/components/home/parallel-highway-tasks";
import { HighwayTimeline } from "@/components/home/parallel-highway-timeline";
import { useOnScreen } from "@/components/home/use-on-screen";

// How long the finished race stays up after the slider last moved.
const SETTLE_MS = 2500;

// The idea behind duplicates, told as a road whose length is the clock: tasks
// one after another take the sum of their times, a lane each takes the time of
// one, and the slider sets how many there are. The loop stands still off
// screen and when paused, shows how it ends while the slider is in use, and is
// not drawn moving at all under reduced motion.
export function ParallelHighway() {
  const figure = useRef<HTMLElement>(null);
  const { seen } = useOnScreen(figure);
  const [paused, setPaused] = useState(false);
  const [tasks, setTasks] = useState(DEFAULT_TASKS);
  const [settling, setSettling] = useState(false);
  const { label, serial, saved } = taskTimes(tasks);

  useEffect(() => {
    if (!settling) return;
    const timer = setTimeout(() => setSettling(false), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [settling, tasks]);

  const changeTasks = (next: number) => {
    setTasks(next);
    setSettling(true);
  };

  return (
    <section className="pb-16 sm:pb-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <header className="mb-8 flex flex-col items-center text-center sm:mb-10">
          <h2 className="text-balance text-sm font-semibold tracking-wide text-gray-600 sm:text-[15px] dark:text-gray-300">
            Run AI agents in parallel without overwriting one another
          </h2>
          <p className="mt-3 text-balance text-[min(2rem,8.4vw)] leading-[1.02] font-extrabold tracking-[-0.04em] text-gray-900 sm:mt-3.5 sm:text-5xl lg:text-6xl dark:text-white">
            Duplicate your project.
            <br />
            <span className="text-[#2563eb] dark:text-[#60a5fa]">Multiply yourself.</span>
          </p>
          <p className="mt-4 max-w-[640px] text-balance text-base leading-relaxed text-gray-500 sm:text-[17px] dark:text-gray-400">
            Each agent gets an lpm duplicate: a full copy of your project as it
            is right now, with the uncommitted edits, .env files and
            node_modules a Git worktree leaves behind. Stop waiting for one
            agent to finish and build several tasks at once.
          </p>
        </header>

        <figure
          ref={figure}
          data-hw-still={!seen || paused ? "" : undefined}
          data-hw-done={settling ? "" : undefined}
          className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6 dark:border-gray-800 dark:bg-white/[0.02]"
        >
          <figcaption className="sr-only">
            A timeline where the road is the clock. One agent at a time gets
            through {label} in {serial}. With lpm duplicates every task has an
            agent and a lane of its own, they all drive at once and are done in{" "}
            {PARALLEL_TIME}
            {tasks > 1 ? `, so you get back ${saved}` : ""}.
          </figcaption>
          <HighwayTimeline tasks={tasks} />
          <div className="mt-5 grid gap-x-12 gap-y-5 border-t border-gray-200 pt-5 md:grid-cols-[minmax(0,1fr)_minmax(0,320px)] md:items-center dark:border-gray-800">
            <HighwaySlider tasks={tasks} onTasks={changeTasks} />
            <div className="flex items-center justify-between gap-4">
              <p className="text-pretty text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                Drag to add lanes above. Example: each task takes an agent about{" "}
                {TASK_MINUTES} minutes.
              </p>
              <MotionToggle
                paused={paused}
                onToggle={() => setPaused((p) => !p)}
                className="shrink-0 motion-reduce:hidden"
              />
            </div>
          </div>
        </figure>
      </div>
    </section>
  );
}
