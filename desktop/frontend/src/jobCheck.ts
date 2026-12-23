import { providerMeta } from "./agentStatus";
import type { JobHistoryEntry, JobThread } from "./jobsFormat";
import { fencedBlock } from "./mentionGitCapture";
import { getSettings } from "./store/settings";

// The command an automation runs once its work is done, when it didn't pass.

export function jobCheckFailed(entry: JobHistoryEntry): boolean {
  return entry.result === "completed" && entry.verified === false;
}

/** Whether a run's page has anything to read beyond its row. */
export function jobThreadOpens(thread: JobThread): boolean {
  return Boolean(thread.root.output) || jobCheckFailed(thread.root) || thread.replies.length > 0;
}

/** "exit 1", or nothing for a check that never ended by itself. */
export function jobCheckExit(entry: JobHistoryEntry): string {
  return entry.verifyExitCode === undefined ? "" : `exit ${entry.verifyExitCode}`;
}

/** Who the check is sent to. A paired computer's default agent isn't known here. */
export function jobCheckAgent(agent: string, elsewhere: boolean): string {
  if (!agent && elsewhere) return "the agent";
  return providerMeta(agent || getSettings().aiCli || "claude").short;
}

/** The failed check, told to the agent whose run it was. */
export function jobCheckPrompt(entry: JobHistoryEntry): string {
  const exit = jobCheckExit(entry);
  const command = entry.verifyCommand?.trim();
  const said = entry.verifyOutput?.trim();
  return [
    `The check that runs after you finish failed${exit && ` (${exit})`}.`,
    command && fencedBlock("It ran", command).trimEnd(),
    said ? fencedBlock("It said", said).trimEnd() : "It printed nothing.",
    command
      ? "Fix what it found, then run it again to make sure it passes."
      : "Fix what it found, then check your work again.",
  ]
    .filter(Boolean)
    .join("\n\n");
}
