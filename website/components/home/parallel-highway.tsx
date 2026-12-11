"use client";

import { useRef, useState } from "react";
import { Check, TriangleAlert } from "lucide-react";
import { MotionToggle } from "@/components/home/paired-devices-pause";
import { HighwayCar } from "@/components/home/parallel-highway-car";
import { HighwayRow } from "@/components/home/parallel-highway-row";
import { useOnScreen } from "@/components/home/use-on-screen";
import { SectionHeader } from "@/components/section-header";

const LANES = [
  { color: "#e8603c", task: "Sign-in page" },
  { color: "#0d9488", task: "Cart bug" },
  { color: "#7c3aed", task: "Payments" },
];

const ROAD = "relative overflow-hidden rounded-xl bg-[#374151]";
const LANE_DASH = "repeating-linear-gradient(90deg, #f9fafb 0 28px, transparent 28px 52px)";

// The idea behind duplicates, told as traffic: three agents in one lane pile
// into each other, three lanes get every car to its own exit. The loop stands
// still off screen and when paused, and is not drawn moving at all under
// reduced motion.
export function ParallelHighway() {
  const figure = useRef<HTMLElement>(null);
  const { seen } = useOnScreen(figure);
  const [paused, setPaused] = useState(false);

  return (
    <section className="pb-16 sm:pb-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeader
          className="mb-10 sm:mb-12"
          title="Run AI agents in parallel without overwriting one another"
          description="Each agent gets an lpm duplicate: a full copy of your project as it is right now, with the uncommitted edits, .env files and node_modules a Git worktree leaves behind. Stop waiting for one agent to finish and build several tasks at once."
        />

        <figure
          ref={figure}
          data-hw-still={!seen || paused ? "" : undefined}
          className="flex flex-col gap-4 sm:gap-5"
        >
          <figcaption className="sr-only">
            Three AI agents driving in one lane pile into each other. With lpm
            duplicates each agent drives its own lane of the highway and takes
            its own exit: sign-in page, cart bug and payments.
          </figcaption>

          <HighwayRow
            title="One shared lane"
            subtitle="Every agent on one road."
            side={
              <div aria-hidden="true" className="hidden justify-center lg:flex">
                <div className="grid h-[110px] w-[110px] rotate-45 place-items-center rounded-xl bg-amber-400 shadow-[inset_0_0_0_4px_#fbbf24,inset_0_0_0_7px_#111]">
                  <p className="-rotate-45 text-center text-xs leading-tight font-extrabold tracking-wide text-gray-950 uppercase">
                    3 agents
                    <br />1 lane
                  </p>
                </div>
              </div>
            }
          >
            <div
              aria-hidden="true"
              className={`${ROAD} h-[84px] shadow-[inset_0_5px_0_#4b5563,inset_0_-5px_0_#4b5563] [--hw-crash:32%] sm:[--hw-crash:50%]`}
            >
              <span className="absolute inset-x-0 top-[9px] h-[3px] bg-gray-50" />
              <span className="absolute inset-x-0 bottom-[9px] h-[3px] bg-gray-50" />
              <HighwayCar color={LANES[2].color} className="hw-third top-[26px]" />
              <HighwayCar color={LANES[1].color} className="hw-second top-[26px]" />
              <HighwayCar color={LANES[0].color} className="hw-lead top-[26px]" />
              <span className="hw-crash-badge absolute top-[25px] left-[calc(var(--hw-crash)+72px)] inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-2.5 py-1.5 text-xs font-bold whitespace-nowrap text-white sm:left-[calc(var(--hw-crash)+84px)] sm:px-3 sm:text-[13px]">
                <TriangleAlert className="h-3.5 w-3.5" strokeWidth={2.4} />
                Pile-up
              </span>
            </div>
          </HighwayRow>

          <HighwayRow
            lpm
            title="lpm duplicates"
            subtitle="A full copy, a lane each."
            side={
              <ol aria-hidden="true" className="grid gap-1.5 sm:grid-cols-3 lg:grid-cols-1">
                {LANES.map((lane, i) => (
                  <li
                    key={lane.task}
                    className="flex h-[46px] items-center justify-between gap-2 rounded-lg bg-[#166534] px-3 text-white shadow-[inset_0_0_0_2px_#166534,inset_0_0_0_4px_#fff]"
                  >
                    <span className="flex flex-col leading-tight">
                      <span className="text-[10px] font-bold tracking-[0.08em]">
                        EXIT {i + 1}
                      </span>
                      <span className="text-sm font-bold">{lane.task}</span>
                    </span>
                    <span
                      className="hw-arrive grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-white text-[#166534]"
                      style={{ animationDelay: `${i * 0.15}s` }}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                  </li>
                ))}
              </ol>
            }
          >
            <div aria-hidden="true" className={`${ROAD} py-2`}>
              {LANES.map((lane, i) => (
                <div key={lane.task} className="relative h-[52px]">
                  {i > 0 && (
                    <span
                      className="hw-dash absolute inset-x-0 -top-0.5 h-1"
                      style={{ backgroundImage: LANE_DASH }}
                    />
                  )}
                  <HighwayCar
                    color={lane.color}
                    className="hw-drive top-[10px]"
                    style={{ animationDelay: `${i * 0.15}s` }}
                  />
                </div>
              ))}
            </div>
          </HighwayRow>
        </figure>

        <div className="mt-6 flex items-center justify-center gap-4">
          <p className="text-pretty text-center text-sm text-gray-700 sm:text-[15px] dark:text-gray-300">
            <span className="font-semibold text-gray-900 dark:text-white">
              Open more lanes, not more crashes.
            </span>{" "}
            Each agent drives its own copy and takes its own exit.
          </p>
          <MotionToggle
            paused={paused}
            onToggle={() => setPaused((p) => !p)}
            className="shrink-0 motion-reduce:hidden"
          />
        </div>
      </div>
    </section>
  );
}
