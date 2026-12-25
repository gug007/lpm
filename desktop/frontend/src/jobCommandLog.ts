// What an automation's command printed, for a box that shows it as a terminal
// would: spaces and line breaks as they are, without colours.
import { stripAnsi } from "./components/terminal/filterLines";
import type { JobHistoryEntry, JobInfo } from "./jobsFormat";

// A progress line written over itself reads as what it said last.
function lastWritten(line: string): string {
  const kept = line.replace(/\r+$/, "");
  return kept.slice(kept.lastIndexOf("\r") + 1);
}

// Every control character but the tab and the line feed.
const UNPRINTABLE = /[^\P{Cc}\t\n]/gu;

export function commandLog(raw: string | undefined): string {
  return stripAnsi(raw ?? "")
    .split("\n")
    .map(lastWritten)
    .join("\n")
    .replace(UNPRINTABLE, "")
    .replace(/^(?:[ \t]*\n)+/, "")
    .trimEnd();
}

/** The last few lines of it, for a run that is still going. */
export function commandLogTail(log: string, maxLines = 12): string {
  return log.split("\n").slice(-maxLines).join("\n");
}

export function runsCommand(job: Pick<JobInfo, "runKind">): boolean {
  return job.runKind === "cmd";
}

// Results lpm explains in a sentence of its own; the command never ran.
const EXPLAINED = /^(skipped-|pending-)/;

/** Whether the entry holds what a command printed, not an agent's message from
 *  before the job ran a command, nor lpm's own words on why it didn't run. */
export function isCommandOutput(job: Pick<JobInfo, "runKind">, entry: JobHistoryEntry): boolean {
  if (!runsCommand(job) || !entry.output || EXPLAINED.test(entry.result)) return false;
  if (entry.session !== undefined || entry.costUsd !== undefined || entry.question !== undefined) return false;
  return entry.result !== "error" || entry.durationSecs !== undefined || entry.output.trim().includes("\n");
}
