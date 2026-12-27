import { launchEfforts } from "./agentLaunchModel";
import { switchEffortUnion, switchableCLI, type ModelPick, type SwitchableCLI } from "./agentModelSwitch";
import { agentLabel } from "./aiLimit";
import type { StartedTab } from "./hooks/terminals/types";
import { detectAICLI } from "./slashCommands";
import { runsName, type TaskRuns } from "./taskRuns";
import { aiKnowsModel, aiModelLabel, aiModels, aiPickLabel } from "./types";

// The levels `model` takes. One lpm doesn't know, or none named, may be any of the
// CLI's, so it gets every level one of them takes.
function levelsFor(cli: SwitchableCLI, model: string): string[] {
  const levels =
    model && aiKnowsModel(cli, model)
      ? launchEfforts(cli, model)
      : switchEffortUnion(cli, aiModels(cli), launchEfforts);
  return levels.map((e) => e.value).filter(Boolean);
}

// Why what a task runs can't start on the model and level asked for, which would
// otherwise be left off without a word or fail inside the agent. A model lpm
// doesn't know passes: the CLI may have newer ones.
export function refusedPick({ model, effort }: ModelPick, runs: TaskRuns): string | null {
  const name = runsName(runs);
  const cli = runs.type === "terminal" ? switchableCLI(detectAICLI(runs.cmd)) : null;
  if (!cli) {
    return `a model and effort can only be set for Claude Code and Codex, and ${name} doesn't start either in a terminal`;
  }
  const other = cli === "claude" ? "codex" : "claude";
  if (!aiKnowsModel(cli, model) && aiKnowsModel(other, model)) {
    return `${aiModelLabel(other, model)} is a model of ${agentLabel(other)}, and ${name} starts ${agentLabel(cli)}`;
  }
  const levels = levelsFor(cli, model);
  if (!effort || levels.includes(effort)) return null;
  return `${aiPickLabel(cli, model)} has no effort "${effort}". It takes ${levels.join(", ")}`;
}

// Says that a run's model and level reached nothing: its tab was open with the
// last run still going, which is only sent the prompt.
export function unusedPick(pick: ModelPick | undefined, tab: StartedTab | undefined): string | null {
  return pick && tab?.busy ? "The tab was already open, and the agent running in it keeps its own model and effort." : null;
}
