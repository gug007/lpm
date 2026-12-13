import { HighwayTrail } from "@/components/home/parallel-highway-trail";

export type HighwayLane = {
  color: string;
  task: string;
};

type Props = {
  lanes: HighwayLane[];
};

const TRACK = "relative h-8 rounded-full bg-gray-100 sm:h-9 dark:bg-white/[0.07]";
const HEADING = "flex items-baseline justify-between gap-3 font-bold";

const TICKS = [
  { label: "0", at: "left-0" },
  { label: "30m", at: "left-1/3 -translate-x-1/2" },
  { label: "1h", at: "left-2/3 -translate-x-1/2" },
  { label: "1h 30m", at: "right-0" },
];

// The road's length is the clock, 30 minutes a task. One at a time, each car
// starts where the last one stopped; in lpm duplicates they all start at 0,
// and the road they leave empty is the time you get back.
export function HighwayTimeline({ lanes }: Props) {
  return (
    <div
      aria-hidden="true"
      className="rounded-2xl border border-gray-200 bg-white p-4 [--hw-label:0px] sm:p-6 sm:[--hw-label:140px] dark:border-gray-800 dark:bg-white/[0.02]"
    >
      <div className={HEADING}>
        <span className="text-sm text-gray-900 sm:text-[15px] dark:text-white">One at a time</span>
        <span className="text-xs text-red-700 sm:text-[13px] dark:text-red-400">Done at 1h 30m</span>
      </div>
      <div className={`${TRACK} mt-3 ml-[var(--hw-label)] flex`}>
        {lanes.map((lane, i) => (
          <div key={lane.task} className="relative flex-1">
            <HighwayTrail color={lane.color} step={i} />
          </div>
        ))}
      </div>

      <div className={`${HEADING} mt-6`}>
        <span className="text-sm text-gray-900 sm:text-[15px] dark:text-white">lpm duplicates</span>
        <span className="text-xs text-green-700 sm:text-[13px] dark:text-green-400">Done at 30m</span>
      </div>
      <div className="relative mt-3 flex flex-col gap-2 sm:gap-1">
        {lanes.map((lane) => (
          <div key={lane.task} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-0">
            <span className="text-xs leading-4 whitespace-nowrap text-gray-700 sm:w-[var(--hw-label)] sm:shrink-0 sm:pr-2 sm:text-[13px] dark:text-gray-300">
              {lane.task}
            </span>
            <div className="flex-1">
              <div className={`${TRACK} w-1/3`}>
                <HighwayTrail color={lane.color} step={0} />
              </div>
            </div>
          </div>
        ))}
        <div className="hw-saved absolute inset-y-0 right-0 left-[calc(var(--hw-label)_+_(100%_-_var(--hw-label))_/_3_+_8px)] flex flex-col justify-center gap-2 px-1">
          <span className="text-center text-sm font-extrabold text-green-700 sm:text-[15px] dark:text-green-400">
            You get back 1h
          </span>
          <span className="relative h-3 border-x-2 border-green-500 dark:border-green-400">
            <span className="absolute inset-x-0 top-[5px] h-0.5 bg-green-500 dark:bg-green-400" />
          </span>
        </div>
      </div>

      <div className="relative mt-5 ml-[var(--hw-label)] h-6 border-t border-gray-300 font-mono text-[11px] text-gray-500 dark:border-white/15 dark:text-gray-400">
        {TICKS.map((tick) => (
          <span key={tick.label} className={`absolute top-2 leading-none ${tick.at}`}>
            {tick.label}
          </span>
        ))}
      </div>
    </div>
  );
}
