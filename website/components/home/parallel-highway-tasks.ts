export const TASK_MINUTES = 30;
export const MIN_TASKS = 1;
export const MAX_TASKS = 20;
export const DEFAULT_TASKS = 3;

export function duration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export const PARALLEL_TIME = duration(TASK_MINUTES);

export function taskTimes(tasks: number) {
  return {
    label: `${tasks} ${tasks === 1 ? "task" : "tasks"}`,
    serial: duration(tasks * TASK_MINUTES),
    saved: duration((tasks - 1) * TASK_MINUTES),
  };
}

const TICK_STEPS = [30, 60, 120, 180];
const MAX_TICK_GAPS = 4;
// A mark this close to the end would run into the total's own label.
const END_GAP = 0.18;

// The road's clock marks: where each sits along it, from 0 to 1, with the
// total always last.
export function clockTicks(tasks: number) {
  const total = tasks * TASK_MINUTES;
  const step =
    TICK_STEPS.find((minutes) => total / minutes <= MAX_TICK_GAPS) ??
    TICK_STEPS[TICK_STEPS.length - 1];
  const ticks = [{ label: "0", at: 0 }];
  for (let minutes = step; minutes < total * (1 - END_GAP); minutes += step) {
    ticks.push({ label: duration(minutes), at: minutes / total });
  }
  ticks.push({ label: duration(total), at: 1 });
  return ticks;
}
