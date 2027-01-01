// Every automation paused at once, on this computer and the connected ones,
// while each keeps its own switch: what the header offers, and what the rows
// say about it.

import { PauseJobs, PeerInvoke, ResumeJobs } from "../bridge/commands";
import { errorText } from "./errorText";
import { expandSchedule, skippedSlot } from "./jobsOccurrences";
import type { JobInfo } from "./jobsFormat";
import { jobArchived, jobOnHold } from "./jobStanding";
import { clockTime, dayOf } from "./jobNextRun";
import { toast } from "./notifications/toast";
import { plural } from "./projectArchive";
import { HOUR, dayOffset, nextMorning } from "./sendLater/time";

/** A pause as a computer says it; without `until` it lasts until resumed. */
export interface JobsPause {
  until?: number;
}

/** Whether nothing starts `job` by itself at `at`, in seconds. */
export function isPausedAt(job: JobInfo, at: number): boolean {
  return job.paused !== undefined && (job.paused.until === undefined || at < job.paused.until);
}

/** "until 11:12", "until tomorrow at 09:00", or "" when nobody knows. */
export function pausedUntil({ until }: JobsPause, now: Date = new Date()): string {
  if (until === undefined) return "";
  const at = new Date(until * 1000);
  const day = dayOf(at, now);
  return `until ${day === "today" ? "" : `${day} at `}${clockTime(at)}`;
}

export interface PausedComputer extends JobsPause {
  host?: string;
}

/** The computers whose automations are paused, and whether that's all of them. */
export function pausedComputers(jobs: JobInfo[], now = Date.now() / 1000): { paused: PausedComputer[]; all: boolean } {
  const byHost = new Map<string | undefined, PausedComputer | null>();
  for (const job of jobs) {
    if (!job.valid || job.offline) continue;
    byHost.set(job.host, isPausedAt(job, now) ? { host: job.host, until: job.paused?.until } : null);
  }
  const paused = [...byHost.values()].filter((pause) => pause !== null);
  return { paused, all: paused.length > 0 && paused.length === byHost.size };
}

// The runs `jobs` would have started by themselves by `until`; one that shares
// its schedule between projects counts once, as its row does.
function runsBy(jobs: JobInfo[], until: number, now: number): string {
  let count = 0;
  let more = false;
  for (const job of jobs) {
    if (!job.valid || !job.enabled || job.offline || jobArchived(job) || jobOnHold(job)) continue;
    const anchors = { nextFireAt: job.nextFireAt, lastRunAt: job.lastRunAt };
    const { slots, truncated } = expandSchedule(job.schedule, { from: now, to: until - 1 }, anchors);
    more ||= truncated;
    const ahead = slots.filter((slot) => slot.at > now);
    for (const slot of ahead) count += slot.count;
    if (skippedSlot(ahead, job)) count -= 1;
  }
  if (more) return "hundreds of runs skipped";
  return count === 0 ? "" : `${plural(count, "run")} skipped`;
}

export interface PauseChoice {
  label: string;
  note: string;
  until?: number;
}

export function pauseChoices(jobs: JobInfo[], now: number = Date.now()): PauseChoice[] {
  const timed = (label: string, ms: number): PauseChoice => {
    const until = Math.floor(ms / 1000);
    const at = `Until ${clockTime(new Date(ms))}`;
    return { label, until, note: [at, runsBy(jobs, until, Math.floor(now / 1000))].filter(Boolean).join(", ") };
  };
  const morning = nextMorning(now);
  return [
    timed("For an hour", now + HOUR),
    timed(dayOffset(morning, now) === 0 ? "Until this morning" : "Until tomorrow morning", morning),
    { label: "Until I resume them", note: "Nothing starts by itself" },
  ];
}

// `hosts` holds undefined for this computer. One that's out of reach, or runs an
// lpm without this, says so and keeps going as it was.
async function onEach(
  hosts: (string | undefined)[],
  verb: string,
  here: () => Promise<void>,
  there: (slug: string) => Promise<unknown>,
  nameOf: (slug: string) => string,
): Promise<void> {
  await Promise.all(
    hosts.map((host) =>
      (host ? there(host) : here()).catch((err) =>
        toast.error(`Couldn't ${verb} the automations on ${host ? nameOf(host) : "this computer"}: ${errorText(err)}`),
      ),
    ),
  );
}

export function pauseJobsOn(hosts: (string | undefined)[], until: number | undefined, nameOf: (slug: string) => string) {
  const args = { until: until ?? null };
  return onEach(hosts, "pause", () => PauseJobs(args.until), (slug) => PeerInvoke(slug, "pause_jobs", args), nameOf);
}

export function resumeJobsOn(hosts: (string | undefined)[], nameOf: (slug: string) => string) {
  return onEach(hosts, "resume", () => ResumeJobs(), (slug) => PeerInvoke(slug, "resume_jobs", {}), nameOf);
}
