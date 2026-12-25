import type { CSSProperties } from "react";
import {
  clockTicks,
  PARALLEL_TIME,
  taskTimes,
} from "@/components/home/parallel-highway-tasks";
import { HighwayTrail } from "@/components/home/parallel-highway-trail";

const LANES = [
  { color: "#e8603c", task: "Sign-in page" },
  { color: "#0d9488", task: "Cart bug" },
  { color: "#7c3aed", task: "Payments" },
  { color: "#2563eb", task: "Search" },
  { color: "#db2777", task: "Dark mode" },
  { color: "#b45309", task: "Emails" },
];

// The lanes share one fixed height, so the slider under them stays put while
// it adds more. Past the named tasks they are too thin for a name each.
const ROAD_HEIGHT = 124;
const LANE_HEIGHT = 36;

function laneSize(tasks: number) {
  const gap = tasks > 10 ? 1 : 4;
  return {
    gap,
    height: Math.min(LANE_HEIGHT, (ROAD_HEIGHT - gap * (tasks - 1)) / tasks),
  };
}

const TRACK = "relative rounded-full bg-gray-100 dark:bg-white/[0.07]";
const HEADING =
  "flex items-baseline justify-between gap-3 text-sm font-bold text-gray-900 sm:text-[15px] dark:text-white";
const DONE = "text-xs tabular-nums sm:text-[13px]";
const TASK = "text-xs whitespace-nowrap text-gray-700 sm:text-[13px] dark:text-gray-300";

export function HighwayTimeline({ tasks }: { tasks: number }) {
  const { serial, saved } = taskTimes(tasks);
  const { gap, height } = laneSize(tasks);
  const named = tasks <= LANES.length;
  const lanes = Array.from({ length: tasks }, (_, i) => LANES[i % LANES.length]);

  return (
    <div
      aria-hidden="true"
      className="hw-road [--hw-label:84px] sm:[--hw-label:140px]"
      style={{ "--hw-tasks": tasks } as CSSProperties}
    >
      <div className={HEADING}>
        <span>One at a time</span>
        <span className={`${DONE} text-red-700 dark:text-red-400`}>Done at {serial}</span>
      </div>
      <div
        className={`${TRACK} mt-3 ml-[var(--hw-label)] flex h-9`}
        style={{ "--hw-lane": `${LANE_HEIGHT}px` } as CSSProperties}
      >
        {lanes.map((lane, i) => (
          <div key={i} className="relative flex-1">
            <HighwayTrail color={lane.color} step={i} />
          </div>
        ))}
      </div>

      <div className={`${HEADING} mt-6`}>
        <span>lpm duplicates</span>
        <span className={`${DONE} text-green-700 dark:text-green-400`}>Done at {PARALLEL_TIME}</span>
      </div>
      <div className="relative mt-3 flex" style={{ height: ROAD_HEIGHT }}>
        <div className="flex w-[var(--hw-label)] shrink-0 flex-col pr-2" style={{ gap }}>
          {named ? (
            lanes.map((lane) => (
              <span
                key={lane.task}
                className={`${TASK} flex items-center leading-none`}
                style={{ height }}
              >
                {lane.task}
              </span>
            ))
          ) : (
            <span className={`${TASK} my-auto`}>{tasks} copies</span>
          )}
        </div>
        <div className="relative flex-1">
          <div
            className="flex flex-col"
            style={{ gap, width: `${100 / tasks}%`, "--hw-lane": `${height}px` } as CSSProperties}
          >
            {lanes.map((lane, i) => (
              <div key={i} className={TRACK} style={{ height }}>
                <HighwayTrail color={lane.color} step={0} />
              </div>
            ))}
          </div>
          {tasks > 1 && (
            <div
              className="hw-saved absolute top-0 right-0 flex flex-col justify-center gap-2 pl-2"
              style={{ left: `${100 / tasks}%`, height: height * tasks + gap * (tasks - 1) }}
            >
              <span className="text-center text-[13px] font-extrabold text-green-700 tabular-nums sm:text-[15px] dark:text-green-400">
                You get back {saved}
              </span>
              <span className="relative h-3 border-x-2 border-green-500 dark:border-green-400">
                <span className="absolute inset-x-0 top-[5px] h-0.5 bg-green-500 dark:bg-green-400" />
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="relative mt-4 ml-[var(--hw-label)] h-6 border-t border-gray-300 font-mono text-[11px] text-gray-500 dark:border-white/15 dark:text-gray-400">
        {clockTicks(tasks).map(({ label, at }) => (
          <span
            key={label}
            className="absolute top-2 leading-none whitespace-nowrap"
            style={{ left: `${at * 100}%`, transform: `translateX(${at === 0 ? 0 : at === 1 ? -100 : -50}%)` }}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
