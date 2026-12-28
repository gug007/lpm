import { AgentCheckpointPlan, AgentCheckpointRestore } from "../../bridge/commands";
import type { RewindPlan } from "../conversation/rewind";
import { messageOf } from "./undoTurn";

// A rewind to before a prompt whose turn lpm saved the files for: Claude goes
// back in the conversation only and lpm puts back what the chat changed since,
// what commands changed included, or every file when that won't come off alone.
// Claude's own checkpoints do it when lpm can't.

/** The plan, with what lpm puts back, keeping its checkpoint only when lpm holds every file the agent edited since. */
export async function withLpmFiles(projectName: string, terminalId: string, plan: RewindPlan): Promise<RewindPlan> {
  const { checkpoint, ...rest } = plan;
  if (!checkpoint || plan.changed === 0) return rest;
  try {
    const { covered, since, applies, files, others } = await AgentCheckpointPlan(projectName, terminalId, checkpoint, plan.paths, true);
    if (!covered) return rest;
    // A computer on an older lpm says nothing of the later turns, and puts every file back.
    return { ...plan, files: since ? { count: files, whole: !applies, others } : { count: plan.changed, whole: true, others } };
  } catch {
    return rest;
  }
}

export interface FilesBack {
  /** The copy that undoes it. */
  undo?: string;
  /** Why the files stayed as they are, though Claude went back. */
  error?: string;
}

/** Once Claude went back, the files go back to before the prompt's turn, as `plan` says. */
export async function putFilesBack(projectName: string, terminalId: string, plan: RewindPlan): Promise<FilesBack> {
  if (!plan.checkpoint) return {};
  try {
    const { undo } = await AgentCheckpointRestore(projectName, terminalId, plan.checkpoint, plan.files?.whole ?? true, true);
    return { undo };
  } catch (error) {
    return { error: `Claude went back, but lpm couldn't put the files back. ${messageOf(error)}` };
  }
}
