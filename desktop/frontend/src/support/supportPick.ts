import { launchEfforts } from "../agentLaunchModel";
import { aiDefaultModel, type AICLI } from "../types";

/** What the support chat's agent starts with, "" being the agent's own default. */
export interface AgentPick {
  cli: AICLI;
  model: string;
  effort: string;
}

/** `now` with the picked part changed. Another agent starts from the user's
 *  saved model and level when it's their default one; a level the model doesn't
 *  take goes back to its default. */
export function nextPick(now: AgentPick, want: Partial<AgentPick>, saved: AgentPick): AgentPick {
  const cli = want.cli ?? now.cli;
  const base = cli === now.cli ? now : cli === saved.cli ? saved : { cli, model: aiDefaultModel(cli), effort: "" };
  const next = { ...base, ...want };
  const takes = launchEfforts(cli, next.model).some((e) => e.value === next.effort);
  return takes ? next : { ...next, effort: "" };
}
