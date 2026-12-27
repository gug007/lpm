import { spawnPrompt } from "./spawnPrompt";
import { runsName, taskRuns, type TaskRuns } from "./taskRuns";
import type { SpawnTask } from "./types";

type AskedPrompt = { prompt?: string | string[]; agentOnly?: boolean };

// Says that the prompt given with a run reaches nothing: it starts no agent
// that can be handed one, nor a terminal it is typed in. Null when it is used,
// and when none was given.
export function unusedPrompt(asked: AskedPrompt, runs: TaskRuns): string | null {
  const { prompt } = asked;
  const given = typeof prompt === "string" ? prompt.trim() : prompt;
  if (!given?.length || (runs.type === "terminal" && spawnPrompt(asked, runs.cmd))) return null;
  return `The prompt wasn't used: ${runsName(runs)} can't take one.`;
}

// The same for a task a copy of `project` was given by `lpm duplicate` or a
// phone, whose reply says it.
export async function unusedTaskPrompt(project: string, task: SpawnTask): Promise<string | null> {
  if (task.kind === "fork") return null;
  const runs = await taskRuns(project, task);
  return runs && unusedPrompt(task, runs);
}
