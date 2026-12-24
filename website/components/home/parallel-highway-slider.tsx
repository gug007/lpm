import { useId } from "react";
import {
  MAX_TASKS,
  MIN_TASKS,
  PARALLEL_TIME,
  taskTimes,
} from "@/components/home/parallel-highway-tasks";

const TICKS = [MIN_TASKS, 5, 10, 15, MAX_TASKS];

// Where the 22px thumb's centre sits for a value, so the fill and the tick
// labels line up with it.
function thumbAt(value: number) {
  return `calc(11px + (100% - 22px) * ${(value - MIN_TASKS) / (MAX_TASKS - MIN_TASKS)})`;
}

type Props = {
  tasks: number;
  onTasks: (tasks: number) => void;
};

export function HighwaySlider({ tasks, onTasks }: Props) {
  const id = useId();
  const { label, serial } = taskTimes(tasks);

  return (
    <div>
      <label
        htmlFor={id}
        className="block text-sm font-semibold text-gray-900 sm:text-[15px] dark:text-white"
      >
        Tasks at once: <span className="tabular-nums">{tasks}</span>
      </label>
      <div className="relative h-11 text-gray-900 dark:text-gray-100">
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
          aria-valuetext={`${label}: ${serial} one at a time, ${PARALLEL_TIME} with lpm`}
          onChange={(event) => onTasks(Number(event.target.value))}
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
    </div>
  );
}
