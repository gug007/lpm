import { flattenRunnableActions } from "./actionTree";
import { agentName } from "./agentHandoff";
import { switchableCLI } from "./agentModelSwitch";
import { splitByImageTokens } from "./components/composerEditor";
import { flattenSeedText, quoteImagePathForPaste, type ComposerValue } from "./composerValue";
import { pickFor } from "./copyAgents";
import type { CopyDraft } from "./copyDrafts";
import { promptAgent } from "./promptSlot";
import { detectAICLI } from "./slashCommands";
import type { ActionInfo, AICLI, RunMode, SpawnTask } from "./types";

// What a copy starts: the shared run, or one copy's own.
export interface RunChoice {
  mode: RunMode;
  actionName: string;
  command: string;
}

const runAction = (run: RunChoice, actions: ActionInfo[]) =>
  flattenRunnableActions(actions).find((a) => a.name === run.actionName);

function runCommand(run: RunChoice, actions: ActionInfo[]): string | undefined {
  if (run.mode === "none") return undefined;
  return run.mode === "command" ? run.command : runAction(run, actions)?.cmd;
}

// The AI agent a run hands its prompt to, if it does. A prompt is a task for
// one, so any other action or command has nothing to type it into. An agent
// whose own task the prompt can't take the place of leaves it to `tabAgent`,
// the one in the terminal the prompt was typed for.
export function runAgent(run: RunChoice, actions: ActionInfo[], tabAgent: AICLI | null = null): AICLI | null {
  const cmd = runCommand(run, actions);
  return detectAICLI(cmd) && (promptAgent(cmd) ?? tabAgent);
}

// The agent a copy starts in place of its run, `name`d for its row, when the
// run's own can't be handed `prompt`.
export function standIn(
  run: RunChoice,
  prompt: ComposerValue,
  actions: ActionInfo[],
  tabAgent: AICLI | null,
): { agent: AICLI; name: string } | null {
  const cmd = runCommand(run, actions);
  if (!tabAgent || !detectAICLI(cmd) || promptAgent(cmd) || !composerSeed(prompt)) return null;
  return { agent: tabAgent, name: agentName(tabAgent) };
}

// Why, under the run it stands in for. `copyRef`: "each copy", "this copy".
export function standInNote(run: RunChoice, name: string, actions: ActionInfo[], copyRef: string): string {
  const action = run.mode === "action" ? runAction(run, actions) : undefined;
  return `${action ? action.label || action.name : "This command"} can't take a prompt, so ${name} starts on ${copyRef} instead.`;
}

export function samePrompt(a: ComposerValue, b: ComposerValue): boolean {
  if (a.text !== b.text || a.images.length !== b.images.length) return false;
  const paths = new Map(b.images.map((im) => [im.token, im.path]));
  return a.images.every((im) => paths.get(im.token) === im.path);
}

// Resolve the composer's `[Image #N]` tokens for delivery once the copy's agent
// is ready. A text-only prompt is one flattened line; with images the seed
// becomes ordered paste parts — each image path is its own space-padded part,
// bare unless it needs quoting, so the agent lifts it into an image the same way
// a manual composer send does, instead of it arriving as quoted text.
export function composerSeed(value: ComposerValue): string | string[] | undefined {
  const byToken = new Map(value.images.map((im) => [im.token, im.path]));
  const segments = splitByImageTokens(value.text);
  if (!segments.some((s) => s.image !== null && byToken.has(s.image))) {
    return flattenSeedText(value.text.replace(/\[Image #\d+\]/g, "")) || undefined;
  }
  const parts = segments
    .map((s) => {
      if (s.image === null) return flattenSeedText(s.text);
      const path = byToken.get(s.image);
      return path ? ` ${quoteImagePathForPaste(path)} ` : "";
    })
    .filter((p) => p.trim().length > 0);
  return parts.length ? parts : undefined;
}

function tasksOf(run: RunChoice, prompt: ComposerValue, actions: ActionInfo[], tabAgent: AICLI | null): SpawnTask[] {
  const seed = runAgent(run, actions, tabAgent) ? composerSeed(prompt) : undefined;
  const instead = standIn(run, prompt, actions, tabAgent);
  if (instead) return [{ kind: "command", command: instead.agent, prompt: seed }];
  if (run.mode === "action" && run.actionName) return [{ kind: "action", actionName: run.actionName, prompt: seed }];
  if (run.mode === "command" && run.command.trim()) {
    return [{ kind: "command", command: run.command.trim(), prompt: seed }];
  }
  return [];
}

// The tasks each copy starts, index-aligned. `pickModels`: its agent starts on the
// model picked for it.
export function copyTasks(
  copies: CopyDraft[],
  shared: RunChoice,
  prompt: ComposerValue,
  actions: ActionInfo[],
  pickModels: boolean,
  tabAgent: AICLI | null = null,
): SpawnTask[][] {
  return copies.map(({ override, model }) => {
    const run = override ?? shared;
    const tasks = tasksOf(run, override?.prompt ?? prompt, actions, tabAgent);
    const cli = pickModels ? switchableCLI(runAgent(run, actions, tabAgent)) : null;
    return cli ? tasks.map((t) => ({ ...t, launchModel: pickFor(cli, model) })) : tasks;
  });
}

// How many copies are sent the shared prompt.
export function copiesPrompted(
  copies: CopyDraft[],
  shared: RunChoice,
  actions: ActionInfo[],
  tabAgent: AICLI | null = null,
): number {
  const common = runAgent(shared, actions, tabAgent) !== null;
  return copies.filter(({ override }) =>
    override ? override.prompt === null && runAgent(override, actions, tabAgent) !== null : common,
  ).length;
}
