import { flattenRunnableActions } from "./actionTree";
import { EMPTY_PICK, switchableCLI, type ModelPick, type SwitchableCLI } from "./agentModelSwitch";
import type { RunChoice } from "./copyRuns";
import { promptAgent } from "./promptSlot";
import { AI_CLI_OPTIONS, aiEffectiveEffort, aiKnowsModel, type ActionInfo } from "./types";

// The model a copy's agent starts on: a pick made for another agent is no pick.
export function pickFor(cli: SwitchableCLI, pick: ModelPick): ModelPick {
  if (!aiKnowsModel(cli, pick.model)) return EMPTY_PICK;
  return { model: pick.model, effort: aiEffectiveEffort(cli, pick.model, pick.effort) };
}

const SWITCHABLE: readonly SwitchableCLI[] = AI_CLI_OPTIONS.flatMap(({ value }) => switchableCLI(value) ?? []);

// The agents a run can be moved to, run 1's first: the ones its computer has.
export function raceAgents(
  first: SwitchableCLI,
  current: SwitchableCLI,
  installed: Record<string, boolean>,
): SwitchableCLI[] {
  return [first, ...SWITCHABLE.filter((cli) => cli !== first && (installed[cli] || cli === current))];
}

// What starts `cli` in a copy: the project's own action for it, with the flags
// that has, else the bare command.
export function agentRun(cli: SwitchableCLI, actions: ActionInfo[]): RunChoice {
  const action = flattenRunnableActions(actions).find((a) => promptAgent(a.cmd) === cli);
  return action
    ? { mode: "action", actionName: action.name, command: "" }
    : { mode: "command", actionName: "", command: cli };
}
