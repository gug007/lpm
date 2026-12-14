import { useId, useState } from "react";

const TASK_MINUTES = 30;
const MIN_TASKS = 1;
const MAX_TASKS = 20;
const TICKS = [MIN_TASKS, 5, 10, 15, MAX_TASKS];

function duration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

// Where the 22px thumb's centre sits for a value, so the fill and the tick
// labels line up with it.
function thumbAt(value: number) {
  return `calc(11px + (100% - 22px) * ${(value - MIN_TASKS) / (MAX_TASKS - MIN_TASKS)})`;
}

const PARALLEL = duration(TASK_MINUTES);

type Props = {
  className?: string;
};

export function HighwaySpeedup({ className = "" }: Props) {
  const id = useId();
  const [tasks, setTasks] = useState(3);
  const label = `${tasks} ${tasks === 1 ? "task" : "tasks"}`;
  const serial = duration(tasks * TASK_MINUTES);
  const saved = duration((tasks - 1) * TASK_MINUTES);

  return (
    <div
      className={`rounded-2xl border border-gray-200 bg-white p-5 sm:p-8 lg:p-10 dark:border-gray-800 dark:bg-white/[0.02] ${className}`}
    >
      <p className="max-w-[960px] text-xl leading-9 font-medium tracking-[-0.01em] text-pretty text-gray-700 sm:text-2xl sm:leading-10 lg:text-[28px] lg:leading-[42px] dark:text-gray-300">
        Give your agents{" "}
        <span className="inline-block rounded-full bg-gray-900 px-2.5 leading-[1.35] font-bold whitespace-nowrap text-white tabular-nums sm:px-3 dark:bg-white dark:text-gray-900">
          {label}
        </span>
        . One at a time, they finish in{" "}
        <strong className="font-extrabold whitespace-nowrap text-red-700 tabular-nums dark:text-red-400">
          {serial}
        </strong>
        . With lpm, they all finish in{" "}
        <strong className="font-extrabold text-gray-900 tabular-nums dark:text-white">{PARALLEL}</strong>, and you
        get back{" "}
        <strong className="font-extrabold whitespace-nowrap text-green-700 tabular-nums underline decoration-green-300 decoration-4 underline-offset-[6px] dark:text-green-400 dark:decoration-green-500/50">
          {saved}
        </strong>
        .
      </p>

      <label
        htmlFor={id}
        className="mt-6 block text-sm font-semibold text-gray-900 sm:mt-8 dark:text-white"
      >
        Tasks at once
      </label>
      <div className="relative mt-1 h-11 text-gray-900 dark:text-gray-100">
        <span className="absolute inset-x-0 top-[18px] h-2 rounded-full bg-gray-200 dark:bg-white/10" />
        <span
          className="absolute top-[18px] left-0 h-2 rounded-full bg-current"
          style={{ width: thumbAt(tasks) }}
        />
        <input
          id={id}
          type="range"
          min={MIN_TASKS}
          max={MAX_TASKS}
          value={tasks}
          aria-valuetext={`${label}: ${serial} one at a time, ${PARALLEL} with lpm`}
          onChange={(e) => setTasks(Number(e.target.value))}
          className="hw-range absolute inset-0 h-11 w-full"
        />
      </div>
      <div aria-hidden className="relative h-4 font-mono text-xs text-gray-500 dark:text-gray-400">
        {TICKS.map((tick) => (
          <span key={tick} className="absolute -translate-x-1/2" style={{ left: thumbAt(tick) }}>
            {tick}
          </span>
        ))}
      </div>

      <p className="mt-5 text-xs text-gray-500 dark:text-gray-400">
        Example: each task takes an agent about {TASK_MINUTES} minutes.
      </p>
    </div>
  );
}
