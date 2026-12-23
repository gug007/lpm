// A clock time on a day as epoch seconds, read off the clock rather than counted
// from midnight, so a day the clocks change keeps its times. One the clock skips
// slides an hour later and one it repeats is the first, like the scheduler's.
export function clockAt(day: number, minutes: number): number {
  return new Date(day).setHours(0, minutes, 0, 0) / 1000;
}

// A day's clock times in the order they come, each once: one the clock skips can
// slide onto another or past it.
export function clockTimes(day: number, minutes: number[]): number[] {
  const times = new Set(minutes.map((m) => clockAt(day, m)));
  return [...times].sort((a, b) => a - b);
}
