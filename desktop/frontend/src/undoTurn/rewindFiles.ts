import { AgentCheckpointPlan, AgentCheckpointRestore } from "../../bridge/commands";
import type { RewindPlan } from "../conversation/rewind";
import { messageOf } from "./undoTurn";

// A rewind to before a prompt whose turn lpm saved the files for: Claude goes
// back in the conversation only and lpm puts every file back, what commands
// changed included. Claude's own checkpoints do it when lpm can't.

/** The plan, keeping its checkpoint only when lpm holds every file the agent edited since. */
export async function withLpmFiles(projectName: string, terminalId: string, plan: RewindPlan): Promise<RewindPlan> {
  const { checkpoint, ...rest } = plan;
  if (!checkpoint || plan.changed === 0) return rest;
  try {
    const { covered } = await AgentCheckpointPlan(projectName, terminalId, checkpoint, plan.paths);
    return covered ? plan : rest;
  } catch {
    return rest;
  }
}

/** Once Claude went back, every file goes back to before the prompt's turn: the copy that undoes it. */
export async function putFilesBack(projectName: string, terminalId: string, checkpoint: string): Promise<string | undefined> {
  try {
    return (await AgentCheckpointRestore(projectName, terminalId, checkpoint, true)).undo;
  } catch (error) {
    throw new Error(`Claude went back, but lpm couldn't put the files back. ${messageOf(error)}`);
  }
}
