import { launchEfforts } from "./agentLaunchModel";
import { switchEffortUnion, switchableCLI, type ModelPick, type SwitchableCLI } from "./agentModelSwitch";
import { detectAICLI } from "./slashCommands";
import { runsName, taskRuns, type TaskRuns } from "./taskRuns";
import { aiKnowsModel, aiModelLabel, aiModels, aiPickLabel, type SpawnTask } from "./types";

const OTHER: Record<SwitchableCLI, SwitchableCLI> = { claude: "codex", codex: "claude" };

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
export function refusedPick(pick: ModelPick | undefined, runs: TaskRuns): string | null {
  if (!pick?.model && !pick?.effort) return null;
  const name = runsName(runs);
  const cli = runs.type === "terminal" ? switchableCLI(detectAICLI(runs.cmd)) : null;
  if (!cli) {
    return `a model and effort can only be set for Claude Code and Codex, and ${name} doesn't start either in a terminal`;
  }
  const { model, effort } = pick;
  if (model && !aiKnowsModel(cli, model) && aiKnowsModel(OTHER[cli], model)) {
    return `${aiModelLabel(OTHER[cli], model)} is a model of ${aiPickLabel(OTHER[cli], "")}, and ${name} starts ${aiPickLabel(cli, "")}`;
  }
  const levels = levelsFor(cli, model);
  if (!effort || levels.includes(effort)) return null;
  return `${aiPickLabel(cli, model)} has no effort "${effort}". It takes ${levels.join(", ")}`;
}

export async function refusedTaskPick(project: string, task: SpawnTask): Promise<string | null> {
  if (task.kind === "fork" || !task.launchModel) return null;
  const runs = await taskRuns(project, task);
  return runs && refusedPick(task.launchModel, runs);
}
