import { askDeadlineShort, askSummary, waitingAsks, WAITING_LABEL } from "../../../jobAsk";
import { pastRunLabel } from "../../../jobNextRun";
import { quietSinceLastRun } from "../../../jobQuiet";
import { CHECKS_FAILED_LABEL } from "../../../jobRunOutcome";
import { failedStreak, jobOnHold, jobStanding, lastRunTrouble } from "../../../jobStanding";
import {
  formatDuration,
  isBlockedResult,
  jobOutputSnippet,
  jobResultLabel,
  jobResultTone,
  type JobInfo,
} from "../../../jobsFormat";
import { middleTruncate } from "../../../middleTruncate";
import { relativeAgo } from "../../../relativeTime";

export type JobPreviewTone = "error" | "warning" | "running" | "unread" | "muted";

export interface JobPreview {
  prefix: string;
  text: string;
  tone: JobPreviewTone;
  // How old the result in `text` is, once the row's own time is a later one.
  age?: string;
  // What a question does by itself, and when.
  deadline?: string;
}

// A question that decides itself is cut short enough to leave that in sight.
const TIMED_QUESTION_CHARS = 110;
const FAILURE_NOTE_CHARS = 240;
const CHECK_COMMAND_CHARS = 48;

export interface JobRowChip {
  label: string;
  tone: "attention" | "danger";
}

// What a row needs from the user, worn ahead of its line: a question waiting, a
// failed run, or a job that can't run. An automation that's off has none.
export function jobRowChip(job: JobInfo): JobRowChip | null {
  if (job.valid && !job.enabled) return null;
  switch (jobStanding(job)) {
    case "needs-you": {
      const count = waitingAsks(job).length;
      return { label: count > 1 ? `${count} questions` : "Needs you", tone: "attention" };
    }
    case "cant-run":
      return { label: "Can't run", tone: "danger" };
    case "checks-failed":
      return { label: timesInARow(job) ?? CHECKS_FAILED_LABEL, tone: "danger" };
    case "failed":
      return { label: timesInARow(job) ?? "Failed", tone: "danger" };
    default:
      return null;
  }
}

function timesInARow(job: JobInfo): string | null {
  const { count } = failedStreak(job);
  return count > 1 ? `Failed ${count} times in a row` : null;
}

export type JobRowAction = "answer" | "fix" | "retry";

// What the row waits on the user for, as the button that does it.
export function jobRowAction(job: JobInfo): JobRowAction | null {
  switch (jobStanding(job)) {
    case "needs-you":
      return "answer";
    case "cant-run":
      return "fix";
    case "checks-failed":
    case "failed":
      return "retry";
    default:
      return null;
  }
}

// The run did its work, but the command that checks it said no.
function checksFailedPreview(job: JobInfo): JobPreview {
  const command = job.lastVerifyCommand?.replace(/\s+/g, " ").trim();
  const failed = `${command ? middleTruncate(command, CHECK_COMMAND_CHARS) : "The check"} failed after the run`;
  const note = jobOutputSnippet(job.lastNote, FAILURE_NOTE_CHARS);
  return {
    prefix: "",
    text: note ? `${failed} · ${note}` : `${failed}. Open it to see what happened.`,
    tone: "error",
  };
}

// A failed run says how long it ran and why it failed, when its machine
// recorded a reason; older machines only send the result.
function failedPreview(job: JobInfo): JobPreview {
  const label = jobResultLabel(job.lastResult);
  const ran = job.lastDurationSecs ? ` after ${formatDuration(job.lastDurationSecs)}` : "";
  const note = jobOutputSnippet(job.lastNote, FAILURE_NOTE_CHARS);
  return {
    prefix: "",
    text: note ? `${label}${ran} · ${note}` : `${label}${ran}. Open it to see what happened.`,
    tone: "error",
  };
}

// One that keeps failing starts with when it last worked, in place of how the
// newest failure went.
function failingPreview(job: JobInfo, only: JobPreview): JobPreview {
  const { count, workedAt } = failedStreak(job);
  if (count < 2 || workedAt === undefined) return only;
  const worked = workedAt === null ? "Has never worked" : `Last worked ${pastRunLabel(workedAt)}`;
  const reason = lastRunTrouble(job) === "failed" ? jobOutputSnippet(job.lastNote, FAILURE_NOTE_CHARS) : "";
  return { ...only, text: `${worked} · ${reason || only.text}` };
}

// The second line of a job row: what the job last said, unless something about
// its state matters more right now. In a project's tab, `project` is the one
// whose hold counts.
export function jobRowPreview(job: JobInfo, runningText: string, project?: string, now?: number): JobPreview {
  if (!job.valid) {
    return {
      prefix: "",
      text: job.error || "This job can't run — open it to fix its settings.",
      tone: "error",
    };
  }
  const asks = waitingAsks(job);
  if (asks.length > 0) {
    const prefix = asks.length > 1 ? `${asks.length} questions waiting · ` : `${WAITING_LABEL} · `;
    const deadline = askDeadlineShort(asks[0], now);
    const question = askSummary(asks[0]);
    return deadline
      ? { prefix, text: jobOutputSnippet(question, TIMED_QUESTION_CHARS), tone: "warning", deadline }
      : { prefix, text: question, tone: "warning" };
  }
  if (job.running) return { prefix: "", text: runningText, tone: "running" };
  const [hold, ...more] = job.holds?.filter((h) => !project || h.project === project) ?? [];
  if (job.enabled && hold && jobOnHold(job, project)) {
    const copies = more.length > 0 ? `the ${more.length + 1} copies its last runs left` : `${hold.copyName}, the last run's copy`;
    return { prefix: "", text: `On hold until you remove ${copies}`, tone: "warning" };
  }
  // An older lpm says that a run was turned away, not whether the copy is still
  // there. One that does has nothing more to say once the copy is gone.
  const turnedAway = isBlockedResult(job.lastResult);
  if (turnedAway && !job.holds) {
    return { prefix: "", text: jobResultLabel(job.lastResult), tone: "warning" };
  }
  const trouble = lastRunTrouble(job);
  if (trouble) return failingPreview(job, trouble === "failed" ? failedPreview(job) : checksFailedPreview(job));
  if (!turnedAway && jobResultTone(job.lastResult) === "warning") {
    return { prefix: "", text: jobResultLabel(job.lastResult), tone: "warning" };
  }
  const unread = job.unread ?? 0;
  const snippet = jobOutputSnippet(job.lastMessage, 320);
  const description = job.description?.replace(/\s+/g, " ").trim() ?? "";
  return {
    prefix: unread > 1 ? `${unread > 9 ? "9+" : unread} new · ` : "",
    text: snippet || description || jobResultLabel(job.lastResult) || "No runs yet",
    tone: unread > 0 ? "unread" : "muted",
    ...(snippet && job.lastRunAt && quietSinceLastRun(job) ? { age: relativeAgo(job.lastRunAt) } : {}),
  };
}
