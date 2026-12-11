import { WINDOWS } from "./before-after-data";

// Both sides are counted in the same units: the same services and agents, in
// one window per process or in one window.
const COUNT = { before: WINDOWS.length, after: 1 };

const NUMBER = "text-5xl font-bold tracking-tighter tabular-nums sm:text-6xl";
const UNIT = "ml-2 text-xl font-semibold tracking-tight sm:text-2xl";

export function WindowCount({ side }: { side: keyof typeof COUNT }) {
  const n = COUNT[side];
  const count = (
    <>
      <span className={NUMBER}>{n}</span>
      <span className={UNIT}>{n === 1 ? "window" : "windows"}</span>
    </>
  );
  if (side === "after") {
    return (
      <p className="leading-none text-gray-900 dark:text-white">
        <span className="sr-only">After: </span>
        {count}
      </p>
    );
  }
  return (
    <p className="leading-none text-gray-400 dark:text-gray-500">
      <span className="sr-only">Before: </span>
      {/* One drawn line across both sizes: text-decoration would strike the
          number and the unit at two different heights. */}
      <s className="relative inline-block no-underline">
        {count}
        <span
          aria-hidden="true"
          className="absolute inset-x-[-0.15em] top-[58%] h-[3px] -rotate-2 rounded-full bg-gray-400 dark:bg-gray-500"
        />
      </s>
    </p>
  );
}
