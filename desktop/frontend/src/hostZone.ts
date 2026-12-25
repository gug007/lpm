// The time zone of another computer, as it told this one when they connected
// (hosttimezone.rs): an automation runs by the clock of the computer it runs
// on, wherever it's being looked at from.

export interface HostZone {
  // "Europe/Berlin"; empty where that computer only knows how far from UTC it is.
  name?: string;
  // Minutes ahead of UTC when it connected.
  offset: number;
}

// The last place on earth to reach any date: one over there is over everywhere.
export const LAST_ZONE: HostZone = { offset: -720 };

const DAY = 86400;
// Clocks only ever change on a quarter of an hour.
const QUARTER = 900;
const KEPT = 4096;

interface Offsets {
  format: Intl.DateTimeFormat;
  at: Map<number, number>;
}

const zones = new Map<string, Offsets | null>();

function offsetsOf(name: string): Offsets | null {
  let found = zones.get(name);
  if (found === undefined) {
    try {
      const format = new Intl.DateTimeFormat("en-US", {
        timeZone: name,
        hourCycle: "h23",
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
      });
      found = { format, at: new Map() };
    } catch {
      found = null;
    }
    zones.set(name, found);
  }
  return found;
}

// Minutes the zone is ahead of UTC at a moment, given like every time here in
// epoch seconds. A zone this computer doesn't know keeps the offset it came with.
export function zoneOffset(at: number, zone: HostZone): number {
  const offsets = zone.name ? offsetsOf(zone.name) : null;
  if (!offsets) return zone.offset;
  const quarter = Math.floor(at / QUARTER) * QUARTER;
  const known = offsets.at.get(quarter);
  if (known !== undefined) return known;
  const part = Object.fromEntries(
    offsets.format.formatToParts(quarter * 1000).map((p) => [p.type, Number(p.value)]),
  );
  const wall = Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute) / 1000;
  const offset = (wall - quarter) / 60;
  if (offsets.at.size >= KEPT) offsets.at.clear();
  offsets.at.set(quarter, offset);
  return offset;
}

// The moment as the zone's clock reads it, to be taken as UTC.
export function wallClock(at: number, zone: HostZone): Date {
  return new Date((at + zoneOffset(at, zone) * 60) * 1000);
}

// The moment the zone's clock reads `wall`, itself given as if it were UTC. One
// the clock skips slides an hour later and one it repeats is the first, like
// the scheduler's (local_epoch in jobs.rs).
export function zoneEpoch(wall: number, zone: HostZone): number {
  const before = zoneOffset(wall - DAY, zone);
  const after = zoneOffset(wall + DAY, zone);
  const early = wall - before * 60;
  if (before === after || zoneOffset(early, zone) === before) return early;
  const late = wall - after * 60;
  return zoneOffset(late, zone) === after ? late : early;
}

function hereOffset(at: number): number {
  return -new Date(at * 1000).getTimezoneOffset();
}

export function differsFromHere(at: number, zone: HostZone): boolean {
  return zoneOffset(at, zone) !== hereOffset(at);
}

function utcLabel(offset: number): string {
  if (offset === 0) return "UTC";
  const minutes = Math.abs(offset);
  const rest = minutes % 60;
  return `UTC${offset < 0 ? "-" : "+"}${Math.floor(minutes / 60)}${rest ? `:${String(rest).padStart(2, "0")}` : ""}`;
}

// "New York", "UTC", or "UTC+5:30" for a zone without a place to name it by.
export function zoneLabel(zone: HostZone): string {
  const name = zone.name ?? "";
  if (/^(Etc\/)?(UTC|UCT|GMT|Universal|Zulu|Greenwich)$/.test(name)) return "UTC";
  if (!name || name.startsWith("Etc/")) return utcLabel(zone.offset);
  return name.slice(name.lastIndexOf("/") + 1).replaceAll("_", " ");
}

export function zoneHere(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    return "";
  }
}

const CLOCK: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", hour12: false };
const CLOCK_HERE = new Intl.DateTimeFormat(undefined, CLOCK);
const CLOCK_THERE = new Intl.DateTimeFormat(undefined, { ...CLOCK, timeZone: "UTC" });

// "09:00" by the zone's clock, or by this computer's without one.
export function clockIn(at: number, zone?: HostZone): string {
  return zone ? CLOCK_THERE.format(wallClock(at, zone)) : CLOCK_HERE.format(at * 1000);
}

export function dateIn(at: number, zone: HostZone | undefined, options: Intl.DateTimeFormatOptions): string {
  return zone
    ? wallClock(at, zone).toLocaleDateString(undefined, { ...options, timeZone: "UTC" })
    : new Date(at * 1000).toLocaleDateString(undefined, options);
}

export function yearIn(at: number, zone?: HostZone): number {
  return zone ? wallClock(at, zone).getUTCFullYear() : new Date(at * 1000).getFullYear();
}

// How many days this computer's calendar is ahead of the zone's: -1, 0 or 1.
export function daysAheadHere(at: number, zone: HostZone): number {
  const here = new Date(at * 1000);
  const there = wallClock(at, zone);
  const [a, b] = [
    Date.UTC(here.getFullYear(), here.getMonth(), here.getDate()),
    Date.UTC(there.getUTCFullYear(), there.getUTCMonth(), there.getUTCDate()),
  ];
  return Math.round((a - b) / (DAY * 1000));
}

// What a run's time there is on this computer's clock: "13:00", "Thu 19:00" when
// that's another day, "13:00–21:00" for a window. Null while the clocks agree.
export function hereTime(at: number, untilAt: number | undefined, zone?: HostZone): string | null {
  if (!zone || !(differsFromHere(at, zone) || (untilAt !== undefined && differsFromHere(untilAt, zone)))) return null;
  const day = daysAheadHere(at, zone) !== 0 ? `${dateIn(at, undefined, { weekday: "short" })} ` : "";
  return `${day}${clockIn(at)}${untilAt !== undefined ? `–${clockIn(untilAt)}` : ""}`;
}
