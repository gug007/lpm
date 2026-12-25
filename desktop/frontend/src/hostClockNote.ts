import { clockIn, daysAheadHere, differsFromHere, zoneHere, zoneLabel, type HostZone } from "./hostZone";
import { clockOf, slotDate, slotsAhead } from "./jobsFirstRun";
import type { JobInfo, JobSchedule } from "./jobsFormat";

// The computer an automation runs on, when its clock isn't this one's.
export interface OtherClock {
  machine: string;
  zone: HostZone;
}

export function otherClock(machine: string, zone: HostZone | null | undefined): OtherClock | undefined {
  return zone && !(zone.name && zone.name === zoneHere()) ? { machine, zone } : undefined;
}

const DAY_OFF: Record<number, string> = { [-1]: ", the day before", 1: ", the next day" };

// "Times are build-server's (UTC). 09:00 there is 13:00 here." Null for a
// schedule that names no times and while the two clocks agree on every run
// ahead: two places can share a clock for only part of the year.
export function hostClockNote(
  schedule: JobSchedule | null,
  clock: OtherClock | undefined,
  now: Date = new Date(),
  saved?: JobInfo,
): string | null {
  const zone = clockOf(schedule, clock?.zone);
  if (!schedule || !clock || !zone) return null;
  const slots = slotsAhead(schedule, now, saved, zone);
  const first = slots.findIndex((slot) => differsFromHere(slot.at, zone));
  if (first < 0) return null;
  const { at } = slots[first];
  const from = first > 0 ? `From ${slotDate(at, now, zone)}, ` : "";
  const day = DAY_OFF[daysAheadHere(at, zone)] ?? "";
  return `Times are ${clock.machine}'s (${zoneLabel(zone)}). ${from}${clockIn(at, zone)} there is ${clockIn(at)} here${day}.`;
}
