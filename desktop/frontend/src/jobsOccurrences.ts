// Turns a job's schedule into the individual runs it puts on a calendar. The
// flat list only ever needs the single `nextFireAt` the backend computes; a
// board has to know every slot inside a window, which means replaying the
// schedule here. Pure so the expansion rules can be tested directly.

import { WEEKDAYS, type JobInfo, type JobSchedule, type Weekday } from "./jobsFormat";
import { dateRuleMatches, hasDateRule } from "./jobsScheduleRules";
import { cronRunsBetween, parseCron } from "./cronExpr";
import type { HostZone } from "./hostZone";
import { clockAt, clockTimes, dayAt } from "./jobsClock";
import { jobRuns } from "./jobRunsUnread";

export type OccurrenceState =
  | "ran"
  | "running"
  | "due"
  | "past"
  | "paused"
  // Left out while the automation stays on.
  | "skipped"
  // Its switch is off.
  | "off";

export interface JobOccurrence {
  job: JobInfo & { project?: string };
  // Stable per-slot key: the job's row key plus the slot's start.
  key: string;
  at: number;
  // Set when the run time is drawn from a window rather than fixed.
  untilAt?: number;
  state: OccurrenceState;
  // The schedule leaves the exact day or gap to chance, so this is where the
  // job is expected rather than where it will certainly land.
  approximate: boolean;
  // How many runs the slot stands for — a calendar schedule's `times`.
  count: number;
  result?: string;
  // Whether that run passed the job's own check, when it had one.
  verified?: boolean;
  // Messages the slot's own run holds that nobody has read.
  unread: number;
}

export interface Window {
  from: number;
  to: number;
}

// A job firing every couple of minutes would otherwise draw thousands of
// blocks; past this the caller collapses the day into a count.
const MAX_SLOTS = 400;

export interface RawSlot {
  at: number;
  untilAt?: number;
  approximate: boolean;
  count: number;
}

interface ScheduleAnchors {
  nextFireAt?: number | null;
  lastRunAt?: number | null;
}

export interface ExpandResult {
  slots: RawSlot[];
  truncated: boolean;
}

function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// JS weeks start on Sunday; lpm's schedules and board start on Monday.
export function weekdayOf(ms: number): Weekday {
  return WEEKDAYS[(new Date(ms).getDay() + 6) % 7];
}

function runsOnDay(days: Weekday[], day: Weekday): boolean {
  if (days.length === 0 || days.length >= WEEKDAYS.length) return true;
  return days.includes(day);
}

function expandCalendar(
  schedule: Extract<JobSchedule, { mode: "calendar" }>,
  window: Window,
  zone?: HostZone,
): ExpandResult {
  const slots: RawSlot[] = [];
  // A window drawn from a range, or a random pick of the listed days, means the
  // slot marks where the run is expected rather than when it will happen.
  const approximate =
    schedule.untilMinutes !== undefined || (schedule.pickDays ?? 0) > 0;
  const count = Math.max(1, schedule.times ?? 1);

  const byDate = hasDateRule(schedule);
  const minutes = [schedule.atMinutes, ...(schedule.alsoAtMinutes ?? [])];

  let day = dayAt(window.from, zone).getTime();
  const end = dayAt(window.to, zone).getTime();
  while (day <= end && slots.length < MAX_SLOTS) {
    const runs = byDate
      ? dateRuleMatches(schedule, new Date(day))
      : runsOnDay(schedule.days, weekdayOf(day));
    if (runs) {
      const start = clockAt(day, schedule.atMinutes, zone);
      const close = clockAt(day, schedule.untilMinutes ?? schedule.atMinutes, zone);
      // An `until` before `at` would draw a backwards block; treat it as absent
      // rather than inventing a wrap into the next day.
      const until = close > start ? close : undefined;
      for (const at of until === undefined ? clockTimes(day, minutes, zone) : [start]) {
        if ((until ?? at) >= window.from && at <= window.to) {
          slots.push({ at, untilAt: until, approximate, count });
        }
      }
    }
    day = startOfDay(day + 36 * 3600 * 1000);
  }
  return { slots, truncated: slots.length >= MAX_SLOTS };
}

function expandCron(cron: string, window: Window, zone?: HostZone): ExpandResult {
  const parsed = parseCron(cron);
  if (!parsed.ok) return { slots: [], truncated: false };
  const runs = cronRunsBetween(parsed.spec, window.from, window.to, MAX_SLOTS, zone);
  return {
    slots: runs.map((at) => ({ at, approximate: false, count: 1 })),
    truncated: runs.length >= MAX_SLOTS,
  };
}

// An interval held to some hours and days restarts its cadence when each
// day's window opens, so its runs are laid out per day from that opening.
function expandLimitedInterval(
  schedule: Extract<JobSchedule, { mode: "interval" }>,
  window: Window,
  step: number,
  approximate: boolean,
  zone?: HostZone,
): ExpandResult {
  const from = schedule.fromMinutes ?? 0;
  const until = schedule.untilMinutes ?? 24 * 60 - 1;
  const days = schedule.days ?? [];
  const slots: RawSlot[] = [];
  let day = dayAt(window.from, zone).getTime();
  const end = dayAt(window.to, zone).getTime();
  while (day <= end && slots.length < MAX_SLOTS) {
    if (runsOnDay(days, weekdayOf(day))) {
      const open = clockAt(day, from, zone);
      const close = clockAt(day, until, zone);
      for (let at = open; at <= close && slots.length < MAX_SLOTS; at += step) {
        if (at >= window.from && at <= window.to) slots.push({ at, approximate, count: 1 });
      }
    }
    day = startOfDay(day + 36 * 3600 * 1000);
  }
  return { slots, truncated: slots.length >= MAX_SLOTS };
}

function expandInterval(
  schedule: Extract<JobSchedule, { mode: "interval" }>,
  window: Window,
  anchors: ScheduleAnchors,
  zone?: HostZone,
): ExpandResult {
  const step = Math.max(60, Math.round(schedule.everySecs));

  // A gap drawn from a band only pins the next fire; everything either side of
  // it is the stated cadence, not a promise.
  const approximate =
    schedule.everyMaxSecs !== undefined && schedule.everyMaxSecs > step;
  if (schedule.fromMinutes !== undefined || (schedule.days?.length ?? 0) > 0) {
    return expandLimitedInterval(schedule, window, step, approximate, zone);
  }

  // Without a fire point there is nothing to hang the cadence on — the backend
  // supplies one for every enabled job, and a paused job keeps its last run.
  const anchor =
    anchors.nextFireAt ??
    (anchors.lastRunAt != null ? anchors.lastRunAt + step : undefined);
  if (anchor === undefined) return { slots: [], truncated: false };

  const first = anchor - Math.ceil((anchor - window.from) / step) * step;
  const slots: RawSlot[] = [];
  for (let at = first; at <= window.to && slots.length < MAX_SLOTS; at += step) {
    if (at >= window.from) slots.push({ at, approximate, count: 1 });
  }
  return { slots, truncated: slots.length >= MAX_SLOTS };
}

// Every run a schedule puts inside `window`, oldest first; by the clock of
// `zone` for one that runs on a computer in another time zone.
export function expandSchedule(
  schedule: JobSchedule | undefined,
  window: Window,
  anchors: ScheduleAnchors = {},
  zone?: HostZone,
): ExpandResult {
  if (!schedule || schedule.mode === "manual" || schedule.mode === "event" || window.to <= window.from) {
    return { slots: [], truncated: false };
  }
  if (schedule.mode === "cron") return expandCron(schedule.cron, window, zone);
  return schedule.mode === "calendar"
    ? expandCalendar(schedule, window, zone)
    : expandInterval(schedule, window, anchors, zone);
}

// How far from a scheduled slot a recorded run still counts as that slot. A
// run starts when the scheduler gets to it, which is never exactly on the mark.
const RUN_MATCH_SECS = 30 * 60;

// How long the scheduler may hold a set time's run back so that jobs sharing it
// don't all start at once.
export const MAX_HOLD_SECS = 5 * 60;

interface Slot {
  at: number;
  untilAt?: number;
}

// The slot a run due at `at` belongs to, for a schedule that sets its times.
function slotOf<T extends Slot>(occurrences: T[], job: JobInfo, at: number | null | undefined): T | undefined {
  const mode = job.schedule?.mode;
  if (at == null || (mode !== "calendar" && mode !== "cron")) return undefined;
  const slot = occurrences.filter((occ) => occ.at <= at).at(-1);
  const hold = mode === "calendar" ? MAX_HOLD_SECS : 0;
  return slot && at <= (slot.untilAt ?? slot.at + hold) ? slot : undefined;
}

/** The slot of the run left out, when it's among these. */
export function skippedSlot<T extends Slot>(slots: T[], job: JobInfo): T | undefined {
  const { skips, schedule } = job;
  if (skips === undefined) return undefined;
  return schedule?.mode === "interval"
    ? slots.find((slot) => Math.abs(slot.at - skips) <= schedule.everySecs / 2)
    : slotOf(slots, job, skips);
}

// Marks the run left out. A slot that stands for several still has the others.
function markSkipped(occurrences: JobOccurrence[], job: JobInfo): void {
  const slot = skippedSlot(occurrences, job);
  if (!slot || (slot.state !== "due" && slot.state !== "past")) return;
  if (slot.count > 1) slot.count -= 1;
  else slot.state = "skipped";
}

// Whether a run could have started, or will, in a slot of a job that uses some
// of its days at random. The days are drawn where the job runs, so one gone by
// without a run wasn't drawn as far as this side can tell, and none comes
// before the next run.
function mayBeDrawn(occ: JobOccurrence, now: number, upcoming?: JobOccurrence): boolean {
  const { schedule, nextFireAt } = occ.job;
  if (occ === upcoming || schedule?.mode !== "calendar" || !schedule.pickDays) return true;
  if (occ.state === "ran" || occ.state === "running" || occ.state === "skipped") return true;
  const end = occ.untilAt ?? occ.at;
  return end >= now && (nextFireAt == null || end >= nextFireAt);
}

function slotState(
  slot: RawSlot,
  job: JobInfo,
  now: number,
): OccurrenceState {
  if (!job.enabled) return "off";
  const { paused } = job;
  if (paused && slot.at >= now && slot.at < (paused.until ?? Infinity)) return "paused";
  // An open window whose run comes later than it closes has nothing more to run.
  if (slot.untilAt !== undefined && slot.at <= now && job.nextFireAt != null) {
    return job.nextFireAt <= slot.untilAt ? "due" : "past";
  }
  return (slot.untilAt ?? slot.at) >= now ? "due" : "past";
}

// One job's slots inside the window, with what actually happened folded in:
// the live run, and every run we know the outcome of. Slots the backend
// never promised stay marked approximate so the board can draw them softly.
export function jobOccurrences(
  job: JobInfo & { project?: string },
  window: Window,
  now: number,
  keyPrefix: string,
): { occurrences: JobOccurrence[]; truncated: boolean } {
  const { slots, truncated } = expandSchedule(job.schedule, window, {
    nextFireAt: job.nextFireAt,
    lastRunAt: job.lastRunAt,
  });

  const occurrences: JobOccurrence[] = slots
    // Nothing can be said of a slot from before the runs are known: the job
    // didn't exist yet, or its record of them has moved on.
    .filter((slot) => job.runsSince === undefined || (slot.untilAt ?? slot.at) >= job.runsSince)
    .map((slot) => ({
      job,
      key: `${keyPrefix}@${slot.at}`,
      at: slot.at,
      untilAt: slot.untilAt,
      state: slotState(slot, job, now),
      approximate: slot.approximate,
      count: slot.count,
      unread: 0,
    }));

  // No run before the next one was the run of its slot.
  const upcoming = slotOf(occurrences, job, job.nextFireAt);
  if (upcoming?.state === "past") upcoming.state = "due";
  markSkipped(occurrences, job);

  // Each run we have an outcome for takes over the slot it belongs to, so a day
  // shows what happened rather than what was planned. A machine too old to list
  // its runs gives only the last one.
  for (const run of jobRuns(job)) {
    if (run.at < window.from || run.at > window.to) continue;
    const hit = nearestSlot(occurrences, run.at, upcoming);
    if (hit) {
      hit.state = "ran";
      hit.result = run.result;
      hit.verified = run.verified;
      hit.approximate = false;
      hit.at = run.at;
      hit.untilAt = undefined;
      hit.count = 1;
      hit.unread = run.unread;
    } else {
      if (upcoming && run.at >= upcoming.at && upcoming.count > 1) upcoming.count -= 1;
      occurrences.push({
        job,
        key: `${keyPrefix}@ran-${run.at}`,
        at: run.at,
        state: "ran",
        approximate: false,
        count: 1,
        result: run.result,
        verified: run.verified,
        unread: run.unread,
      });
    }
  }

  const since = job.runningSince;
  if (job.running && since !== undefined && since >= window.from && since <= window.to) {
    const hit = nearestSlot(occurrences, since, upcoming);
    if (hit) {
      hit.state = "running";
      hit.result = undefined;
      hit.approximate = false;
      hit.at = since;
      hit.untilAt = undefined;
      hit.count = 1;
    } else {
      occurrences.push({
        job,
        key: `${keyPrefix}@run-${since}`,
        at: since,
        state: "running",
        approximate: false,
        count: 1,
        unread: 0,
      });
    }
  }

  const drawn = occurrences.filter(
    (occ) => mayBeDrawn(occ, now, upcoming) && !startedBeforeKnown(occ),
  );
  drawn.sort((a, b) => a.at - b.at);
  return { occurrences: drawn, truncated };
}

// A window that was open before the runs are known may have had its run by then.
function startedBeforeKnown(occ: JobOccurrence): boolean {
  const known = occ.job.runsSince;
  return occ.state === "past" && occ.untilAt !== undefined && known !== undefined && occ.at < known;
}

function nearestSlot(
  occurrences: JobOccurrence[],
  at: number,
  upcoming: JobOccurrence | undefined,
): JobOccurrence | undefined {
  let best: JobOccurrence | undefined;
  let bestGap = Infinity;
  for (const occ of occurrences) {
    if (occ.state === "ran" || occ.state === "running" || occ.state === "skipped") continue;
    if (occ === upcoming && at < (occ.job.nextFireAt ?? 0)) continue;
    // A windowed slot owns any run inside it, however wide the window is.
    const gap =
      occ.untilAt !== undefined && at >= occ.at && at <= occ.untilAt
        ? 0
        : Math.abs(occ.at - at);
    if (gap < bestGap) {
      bestGap = gap;
      best = occ;
    }
  }
  return bestGap <= RUN_MATCH_SECS ? best : undefined;
}
