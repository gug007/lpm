import { spawnPrompt } from "./spawnPrompt";
import { runsName, type TaskRuns } from "./taskRuns";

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
