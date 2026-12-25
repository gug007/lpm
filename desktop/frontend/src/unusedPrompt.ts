import { resolveRunnableAction } from "./actionTree";
import { actionFromConfig } from "./queuedAction";
import { spawnPrompt } from "./spawnPrompt";
import { useAppStore } from "./store/app";
import type { ActionInfo, SpawnTask } from "./types";

type AskedPrompt = { prompt?: string | string[]; agentOnly?: boolean };

// Says that the prompt given with a run reaches nothing: it starts no agent
// that can be handed one, nor a terminal it is typed in. Null when it is used,
// and when none was given.
export function unusedPrompt(asked: AskedPrompt, runs: Pick<ActionInfo, "cmd" | "type"> & { label?: string }): string | null {
  const { prompt } = asked;
  const given = typeof prompt === "string" ? prompt.trim() : prompt;
  if (!given?.length || (runs.type === "terminal" && spawnPrompt(asked, runs.cmd))) return null;
  const what = runs.label ? `"${runs.label.replace(/\s+/g, " ")}"` : "the command";
  return `The prompt wasn't used: ${what} can't take one.`;
}

// The same for a task a copy of `project` was given by `lpm duplicate` or a
// phone, whose reply says it.
export async function unusedTaskPrompt(project: string, task: SpawnTask): Promise<string | null> {
  if (task.kind === "fork") return null;
  if (task.kind === "command") return unusedPrompt(task, { cmd: task.command, type: "terminal" });
  const listed = useAppStore.getState().projects.find((p) => p.name === project)?.actions ?? [];
  const action = resolveRunnableAction(listed, task.actionName) ?? (await actionFromConfig(project, task.actionName));
  return action && unusedPrompt(task, action);
}
