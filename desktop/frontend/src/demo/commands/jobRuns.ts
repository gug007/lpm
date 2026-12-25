import { emitEvent } from "../ipc";

// The runs the demo's automations have going. One started by hand or by a reply
// works for a few seconds, prints a little, and lands in the job's history.
interface LiveRun {
  since: number;
  stopping?: boolean;
  follows?: number;
  question?: string;
  end: ReturnType<typeof setTimeout>;
  land: Land;
}

// Puts the ended run in the history; a stopped one lands too.
type Land = (result: "completed" | "canceled", tookSecs: number) => void;

export interface RunReply {
  follows: number;
  question: string;
}

const RUN_MS = 9000;
const STOP_MS = 700;
const SAID: [number, string][] = [
  [0, "Looking at what the last run left."],
  [1, "→ Read\n→ Bash"],
  [3, "Everything it changed is still in place, so I'm carrying on from there."],
  [5, "→ Edit\n→ Bash"],
];

const live = new Map<string, LiveRun>();
const keyOf = (jobId: string, project: string) => `${jobId}/${project}`;

export const jobsChanged = (): null => {
  emitEvent("job-status", null);
  return null;
};

function finish(key: string, result: "completed" | "canceled"): void {
  const run = live.get(key);
  if (!run) return;
  live.delete(key);
  run.land(result, Math.max(1, Math.floor(Date.now() / 1000) - run.since));
  jobsChanged();
}

export function startRun(jobId: string, project: string, land: Land, reply?: RunReply): null {
  const key = keyOf(jobId, project);
  if (live.has(key)) return null;
  const end = setTimeout(() => finish(key, "completed"), RUN_MS);
  live.set(key, { since: Math.floor(Date.now() / 1000), ...reply, end, land });
  return jobsChanged();
}

export function stopRun(jobId: string, project: string): null {
  const key = keyOf(jobId, project);
  const run = live.get(key);
  if (!run || run.stopping) return null;
  clearTimeout(run.end);
  run.stopping = true;
  setTimeout(() => finish(key, "canceled"), STOP_MS);
  return jobsChanged();
}

export function liveOutput(jobId: string, project: string): { text: string } | null {
  const run = live.get(keyOf(jobId, project));
  if (!run) return null;
  const secs = Date.now() / 1000 - run.since;
  return { text: SAID.filter(([at]) => at <= secs).map(([, line]) => line).join("\n") };
}

/** The row fields of a job's runs still going, over its `targets`. */
export function liveFields(jobId: string, targets: string[]): Record<string, unknown> {
  const runs = targets.flatMap((project) => {
    const run = live.get(keyOf(jobId, project));
    return run
      ? [{ project, since: run.since, stopping: run.stopping, follows: run.follows, question: run.question }]
      : [];
  });
  if (runs.length === 0) return {};
  return {
    running: true,
    runningSince: Math.min(...runs.map((run) => run.since)),
    runningCount: runs.length,
    liveRuns: runs,
  };
}
