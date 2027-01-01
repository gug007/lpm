import type { CommandMap } from "../backend";
import type { JobSchedule } from "../../jobsFormat";
import { expandSchedule } from "../../jobsOccurrences";
import { continueRun } from "./continuedRuns";
import { jobsChanged as changed, liveFields, liveOutput, startRun, stopRun } from "./jobRuns";
import { savedMemory } from "./memory";
import { projects, seedData } from "./state";

interface JobRow {
  id: string;
  project?: string;
  targets?: string[];
  unread?: number;
  recentRuns?: { at: number; unread?: number }[];
  enabled?: boolean;
  nextFireAt?: number | null;
  skips?: number;
  memory?: { session: string };
  [key: string]: unknown;
}

// The seeded automations whose projects are all in the sidebar.
function jobs(): JobRow[] {
  return (seedData().jobs as JobRow[]).filter((j) =>
    (j.project ? [j.project] : (j.targets ?? [])).every((name) => projects.has(name)),
  );
}

const targetsOf = (job: JobRow) => (job.project ? [job.project] : (job.targets ?? []));

let paused: { until?: number } | undefined;

const rows = () => {
  if (paused?.until !== undefined && paused.until * 1000 <= Date.now()) paused = undefined;
  return jobs().map((job) => ({
    ...job,
    ...liveFields(job.id, targetsOf(job)),
    ...(job.memory && { memory: savedMemory(job.memory, targetsOf(job)) }),
    ...(paused && { paused }),
  }));
};

// The automations an email starts, by the account each names ("" for any).
export function mailJobs() {
  return jobs().flatMap((job) => {
    const schedule = job.schedule as { on?: string; account?: string } | undefined;
    if (schedule?.on !== "mailReceived") return [];
    const targets = targetsOf(job);
    return {
      id: job.id,
      label: String(job.label || job.id),
      project: targets.length === 1 ? targets[0] : "",
      paused: job.enabled === false,
      account: schedule.account ?? "",
    };
  });
}

interface DemoAsk {
  id: string;
  status: string;
  [key: string]: unknown;
}

interface DemoEntry {
  at: number;
  unread?: boolean;
  durationSecs?: number;
  asks?: DemoAsk[];
  [key: string]: unknown;
}

// The job's runs in `project`: a shared job keeps those of its other projects
// apart from its first one's.
function historyOf(jobId: unknown, project: unknown): DemoEntry[] {
  const all = (seedData().jobHistory ??= {});
  const elsewhere = `${String(jobId)}/${String(project)}`;
  return (all[elsewhere in all ? elsewhere : String(jobId)] ??= []) as DemoEntry[];
}

// Where a run's conversation goes on: only a Claude one can.
const resumable = (job: JobRow | undefined, project: unknown) =>
  job?.agent === "claude" ? { terminalIn: String(project) } : {};

function continueJobRun(project: unknown, jobId: unknown, at: unknown) {
  const job = jobs().find((j) => j.id === jobId);
  const entry = historyOf(jobId, project).find((e) => e.at === at);
  if (!job || !entry) throw new Error("That conversation isn't available anymore.");
  return continueRun({
    project: String(project),
    label: String(job.label || job.id),
    emoji: job.emoji as string | undefined,
    prompt: String(entry.question ?? job.description ?? ""),
    output: String(entry.output ?? ""),
    ageMs: (entry.durationSecs ?? 0) * 1000,
  });
}

// Settle the job's open question, and for an answer, the run carrying on.
function settleAsk(project: unknown, jobId: unknown, askId: unknown, answers: unknown): null {
  const job = jobs().find((j) => j.id === jobId);
  if (job) delete job.ask;
  const history = historyOf(jobId, project);
  const asking = history.find((e) => e.asks?.some((a) => a.id === askId));
  const ask = asking?.asks?.find((a) => a.id === askId);
  if (!asking || !ask) return changed();
  const now = Math.floor(Date.now() / 1000);
  Object.assign(ask, answers ? { status: "answered", answers, answeredAt: now } : { status: "dismissed", answeredAt: now });
  if (answers) {
    history.push({
      at: now,
      result: "completed",
      follows: asking.at,
      answerTo: ask.id,
      output: "Got it — carrying on from here.",
      durationSecs: 41,
      ...resumable(job, project),
    });
  }
  return changed();
}

// A run started by hand.
function runNow(jobId: unknown, project: unknown): null {
  const job = jobs().find((j) => j.id === jobId);
  if (!job) return null;
  return startRun(job.id, String(project), (result, durationSecs) => {
    const at = Math.floor(Date.now() / 1000);
    const output = result === "completed" ? "Nothing new since the last run." : undefined;
    historyOf(job.id, project).push({
      at,
      result,
      output,
      durationSecs,
      startedBy: "Run by hand",
      ...(output && resumable(job, project)),
    });
    Object.assign(job, { lastRunAt: at, lastResult: result, lastNote: output, lastDurationSecs: durationSecs });
    delete job.lastVerified;
    if (output) job.lastMessage = output;
  });
}

// The run carrying on with what it was told, as a reply under it.
function followUp(project: unknown, jobId: unknown, at: unknown, message: unknown): null {
  const job = jobs().find((j) => j.id === jobId);
  const history = historyOf(jobId, project);
  const asked = history.find((e) => e.at === at);
  if (!job || !asked) return null;
  const reply = { follows: asked.at, question: String(message) };
  const answer = asked.verified === false ? "Fixed it and ran the check again: it passes now." : "Done — anything else?";
  return startRun(
    job.id,
    String(project),
    (result, durationSecs) =>
      history.push({
        at: Math.floor(Date.now() / 1000),
        result,
        ...reply,
        output: result === "completed" ? answer : undefined,
        durationSecs,
        ...(result === "completed" && resumable(job, project)),
      }),
    reply,
  );
}

// Its next run left out: the one after it is next.
function skipRun(job: JobRow): number | null {
  const now = Date.now() / 1000;
  if (job.skips !== undefined && job.skips > now) return job.skips;
  const at = job.nextFireAt;
  if (!at) return null;
  const ahead = { from: at + 60, to: at + 40 * 86400 };
  job.nextFireAt = expandSchedule(job.schedule as JobSchedule, ahead, { nextFireAt: at }).slots.at(0)?.at ?? null;
  job.skips = at;
  return at;
}

// A run is read up to the one opened; without `at`, all of them are.
function markSeen(job: JobRow, project: string, at: unknown): void {
  const upTo = typeof at === "number" ? at : Infinity;
  for (const entry of historyOf(job.id, project)) if (entry.at <= upTo) entry.unread = false;
  const newIn = (name: string) => historyOf(job.id, name).filter((entry) => entry.unread);
  const unread = targetsOf(job).map((name) => ({ project: name, count: newIn(name).length }));
  job.unread = unread.reduce((sum, { count }) => sum + count, 0);
  if (job.unreadIn) job.unreadIn = unread.filter(({ count }) => count > 0);
  if (project !== targetsOf(job)[0]) return;
  const left = newIn(project);
  const started = new Set(left.map((entry) => entry.at - (entry.durationSecs ?? 0)));
  for (const run of job.recentRuns ?? []) run.unread = started.has(run.at) ? 1 : 0;
}

export const jobCommands: CommandMap = {
  list_all_jobs: () => rows(),
  list_jobs: ({ project }) => rows().filter((j) => j.project === project || j.targets?.includes(String(project))),
  job_history: ({ project, jobId }) => [...historyOf(jobId, project)],
  mark_job_seen: ({ project, jobId, at }) => {
    const job = jobs().find((j) => j.id === jobId);
    if (job) markSeen(job, String(project), at);
    return changed();
  },
  mark_all_jobs_seen: () => {
    for (const job of jobs()) for (const project of targetsOf(job)) markSeen(job, project, undefined);
    return changed();
  },
  pause_jobs: ({ until }) => {
    paused = typeof until === "number" ? { until } : {};
    return changed();
  },
  resume_jobs: () => {
    paused = undefined;
    return changed();
  },
  answer_job_question: ({ project, jobId, askId, answers }) => settleAsk(project, jobId, askId, answers ?? {}),
  dismiss_job_question: ({ project, jobId, askId }) => settleAsk(project, jobId, askId, null),
  send_job_followup: ({ project, jobId, at, message }) => followUp(project, jobId, at, message),
  run_job_now: ({ project, jobId }) => runNow(jobId, project),
  continue_job_run: ({ project, jobId, at }) => continueJobRun(project, jobId, at),
  stop_job_run: ({ project, jobId }) => stopRun(String(jobId), String(project)),
  job_live_output: ({ project, jobId }) => liveOutput(String(jobId), String(project)),
  skip_job_run: ({ jobId }) => {
    const job = jobs().find((j) => j.id === jobId);
    const at = job ? skipRun(job) : null;
    changed();
    return at;
  },
  unskip_job_run: ({ jobId }) => {
    const job = jobs().find((j) => j.id === jobId);
    if (job?.skips) {
      job.nextFireAt = job.skips;
      delete job.skips;
    }
    return changed();
  },
  set_job_enabled: ({ jobId, enabled }) => {
    const job = jobs().find((j) => j.id === jobId);
    if (job) job.enabled = Boolean(enabled);
    return changed();
  },
};
