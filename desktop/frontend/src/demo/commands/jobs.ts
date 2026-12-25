import type { CommandMap } from "../backend";
import { jobsChanged as changed, liveFields, liveOutput, startRun, stopRun } from "./jobRuns";
import { projects, seedData } from "./state";

interface JobRow {
  id: string;
  project?: string;
  targets?: string[];
  unread?: number;
  recentRuns?: { at: number; unread?: number }[];
  enabled?: boolean;
  [key: string]: unknown;
}

// The seeded automations whose projects are all in the sidebar.
function jobs(): JobRow[] {
  return (seedData().jobs as JobRow[]).filter((j) =>
    (j.project ? [j.project] : (j.targets ?? [])).every((name) => projects.has(name)),
  );
}

const targetsOf = (job: JobRow) => (job.project ? [job.project] : (job.targets ?? []));

const rows = () => jobs().map((job) => ({ ...job, ...liveFields(job.id, targetsOf(job)) }));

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

// Settle the job's open question, and for an answer, the run carrying on.
function settleAsk(jobId: unknown, askId: unknown, answers: unknown): null {
  const job = jobs().find((j) => j.id === jobId);
  if (job) delete job.ask;
  const history = (seedData().jobHistory?.[String(jobId)] ?? []) as DemoEntry[];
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
    ((seedData().jobHistory ?? {})[job.id] ??= []).push({ at, result, output, durationSecs });
    Object.assign(job, { lastRunAt: at, lastResult: result, lastNote: output, lastDurationSecs: durationSecs });
    delete job.lastVerified;
    if (output) job.lastMessage = output;
  });
}

// The run carrying on with what it was told, as a reply under it.
function followUp(project: unknown, jobId: unknown, at: unknown, message: unknown): null {
  const job = jobs().find((j) => j.id === jobId);
  const history = (seedData().jobHistory?.[String(jobId)] ?? []) as DemoEntry[];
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
      }),
    reply,
  );
}

// A run is read up to the one opened; without `at`, all of them are.
function markSeen(job: JobRow, at: unknown): void {
  const upTo = typeof at === "number" ? at : Infinity;
  const history = (seedData().jobHistory?.[job.id] ?? []) as DemoEntry[];
  for (const entry of history) if (entry.at <= upTo) entry.unread = false;
  const left = history.filter((entry) => entry.unread);
  job.unread = left.length;
  const started = new Set(left.map((entry) => entry.at - (entry.durationSecs ?? 0)));
  for (const run of job.recentRuns ?? []) run.unread = started.has(run.at) ? 1 : 0;
}

export const jobCommands: CommandMap = {
  list_all_jobs: () => rows(),
  list_jobs: ({ project }) => rows().filter((j) => j.project === project || j.targets?.includes(String(project))),
  job_history: ({ jobId }) => [...(seedData().jobHistory?.[String(jobId)] ?? [])],
  mark_job_seen: ({ jobId, at }) => {
    const job = jobs().find((j) => j.id === jobId);
    if (job) markSeen(job, at);
    return changed();
  },
  mark_all_jobs_seen: () => {
    for (const job of jobs()) markSeen(job, undefined);
    return changed();
  },
  answer_job_question: ({ jobId, askId, answers }) => settleAsk(jobId, askId, answers ?? {}),
  dismiss_job_question: ({ jobId, askId }) => settleAsk(jobId, askId, null),
  send_job_followup: ({ project, jobId, at, message }) => followUp(project, jobId, at, message),
  run_job_now: ({ project, jobId }) => runNow(jobId, project),
  stop_job_run: ({ project, jobId }) => stopRun(String(jobId), String(project)),
  job_live_output: ({ project, jobId }) => liveOutput(String(jobId), String(project)),
  set_job_enabled: ({ jobId, enabled }) => {
    const job = jobs().find((j) => j.id === jobId);
    if (job) job.enabled = Boolean(enabled);
    return changed();
  },
};
