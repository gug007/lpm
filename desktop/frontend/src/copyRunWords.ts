import { findActionByPath } from "./actionTree";
import { agentName } from "./agentHandoff";
import type { ComposerValue } from "./composerValue";
import { runAgent, standIn, type RunChoice } from "./copyRuns";
import { promptAgent } from "./promptSlot";
import type { ActionInfo, AICLI } from "./types";

const NOTHING = "Nothing";

const runsSomething = (run: RunChoice) =>
  (run.mode === "action" && run.actionName.trim() !== "") || (run.mode === "command" && run.command.trim() !== "");

export function actionName(name: string, actions: ActionInfo[]): string {
  const action = findActionByPath(actions, name);
  return action?.label || action?.name || name;
}

export function commandName(command: string): string {
  const agent = promptAgent(command);
  return agent ? agentName(agent) : command.trim();
}

// What a run starts, as its row and the closed section call it.
export function runName(run: RunChoice, prompt: ComposerValue, actions: ActionInfo[], tabAgent: AICLI | null): string {
  if (!runsSomething(run)) return NOTHING;
  const instead = standIn(run, prompt, actions, tabAgent);
  if (instead) return instead.name;
  return run.mode === "action" ? actionName(run.actionName, actions) : commandName(run.command);
}

// What a copy without a run of its own does. `item`: "copy" or "worktree".
export function sharedRunNote(run: RunChoice, name: string, item: string): string {
  const starts = !runsSomething(run)
    ? "Runs nothing"
    : `${run.mode === "command" && name === run.command.trim() ? "Runs" : "Starts"} ${name}`;
  return `${starts}, like every ${item} without a choice of its own.`;
}

// In place of a copy's task when its run starts no agent.
export const untaskedNote = (name: string) =>
  name === NOTHING ? "Runs nothing" : `Runs ${name}, which takes no task`;

// The confirm button: that copies are made, and what then starts in them.
// `runs` holds what each copy starts.
export function createLabel(
  runs: RunChoice[],
  { item, items }: { item: string; items: string },
  actions: ActionInfo[],
  tabAgent: AICLI | null,
): string {
  const count = runs.length;
  if (!runs.some(runsSomething)) return `Create ${count} ${count === 1 ? item : items}`;
  const create = count === 1 ? `Create ${item}` : `Create ${count} ${items}`;
  const agents = new Set(runs.flatMap((run) => runAgent(run, actions, tabAgent) ?? []));
  if (agents.size === 0) return `${create} and run`;
  const [only] = agents;
  return `${create} and start ${agents.size === 1 ? agentName(only) : "agents"}`;
}
