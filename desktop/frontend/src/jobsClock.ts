import { wallClock, zoneEpoch, type HostZone } from "./hostZone";

// The day a moment falls on, as that date's midnight here: by the zone's
// calendar when one is given, so the date is right though the midnight isn't.
export function dayAt(at: number, zone?: HostZone): Date {
  const d = new Date(at * 1000);
  if (!zone) return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const there = wallClock(at, zone);
  return new Date(there.getUTCFullYear(), there.getUTCMonth(), there.getUTCDate());
}

// A clock time on a day as epoch seconds, read off the clock rather than counted
// from midnight, so a day the clocks change keeps its times. One the clock skips
// slides an hour later and one it repeats is the first, like the scheduler's.
// With a zone it's that zone's clock that reads the time on `day`'s date.
export function clockAt(day: number, minutes: number, zone?: HostZone): number {
  const d = new Date(day);
  if (!zone) return d.setHours(0, minutes, 0, 0) / 1000;
  return zoneEpoch(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 0, minutes) / 1000, zone);
}

// A day's clock times in the order they come, each once: one the clock skips can
// slide onto another or past it.
export function clockTimes(day: number, minutes: number[], zone?: HostZone): number[] {
  const times = new Set(minutes.map((m) => clockAt(day, m, zone)));
  return [...times].sort((a, b) => a - b);
}
