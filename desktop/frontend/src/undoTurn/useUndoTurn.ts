import { useCallback, useRef, useState } from "react";
import {
  AgentCheckpointFilePlan,
  AgentCheckpointFileRestore,
  AgentCheckpointPlan,
  AgentCheckpointRestore,
} from "../../bridge/commands";
import { toast } from "../notifications/toast";
import type { ToastAction } from "../notifications/types";
import { peerLacks } from "../peer/lacks";
import { messageOf, tellAgentText, undoingLabel, undoneLabel, type Undone, type UndoPlan, type UndoTarget } from "./undoTurn";

export const UNDO_TOAST_MS = 10_000;

/** An undo waiting on the reader's yes. */
export interface UndoAsk {
  target: UndoTarget;
  plan: UndoPlan;
}

/** Puts the files back as they were before an undo. */
export async function bringBack(target: Pick<UndoTarget, "projectName" | "terminalId">, undo: string): Promise<void> {
  const id = toast.loading("Bringing the files back…");
  try {
    await AgentCheckpointRestore(target.projectName, target.terminalId, undo, true);
    toast.success("Files are back", { id });
  } catch (error) {
    toast.error(messageOf(error), { id });
  }
}

/** The Undo a toast offers after files went back, when lpm kept a copy. */
export const bringBackAction = (target: Pick<UndoTarget, "projectName" | "terminalId">, undo?: string): ToastAction[] =>
  undo ? [{ label: "Undo", onClick: () => void bringBack(target, undo) }] : [];

const planOf = ({ projectName, terminalId, checkpoint, paths, file }: UndoTarget): Promise<UndoPlan> =>
  file
    ? AgentCheckpointFilePlan(projectName, terminalId, checkpoint, file.path)
    : AgentCheckpointPlan(projectName, terminalId, checkpoint, paths ?? null);

const restore = ({ projectName, terminalId, checkpoint, file }: UndoTarget, plan: UndoPlan): Promise<Undone> =>
  file
    ? AgentCheckpointFileRestore(projectName, terminalId, checkpoint, file.path)
    : AgentCheckpointRestore(projectName, terminalId, checkpoint, !plan.applies);

/** Undoes the turn as `plan` says it can be. `tell` puts a line for the agent in the composer. */
export async function undoTurn({ target, plan }: UndoAsk, tell?: (text: string) => void): Promise<boolean> {
  const id = toast.loading(undoingLabel(plan, target));
  try {
    const done = await restore(target, plan);
    const { prompt, file } = target;
    const told: ToastAction[] = tell && prompt ? [{ label: "Tell the agent", onClick: () => tell(tellAgentText(prompt, file?.from)) }] : [];
    toast.success(undoneLabel(plan, target), {
      id,
      duration: UNDO_TOAST_MS,
      actions: [...bringBackAction(target, done.undo), ...told],
    });
    return true;
  } catch (error) {
    toast.error(messageOf(error), { id });
    return false;
  }
}

// Asks what undoing a turn would do, then whether to, then does it.
export function useUndoTurn(tell?: (text: string) => void) {
  const [ask, setAsk] = useState<UndoAsk | null>(null);
  const [checking, setChecking] = useState(false);
  const told = useRef(tell);
  told.current = tell;

  /** Asks first; false when it couldn't tell what undoing would do. */
  const start = useCallback(async (target: UndoTarget) => {
    setChecking(true);
    try {
      const plan = await planOf(target);
      setAsk({ target, plan });
      return true;
    } catch (error) {
      const older = peerLacks("agent_checkpoint_file_plan", error);
      toast.error(older ? "Update lpm on that computer to undo one file from here." : messageOf(error));
      return false;
    } finally {
      setChecking(false);
    }
  }, []);

  const answer = useCallback(
    (go: boolean) => {
      setAsk(null);
      if (go && ask) void undoTurn(ask, told.current);
    },
    [ask],
  );

  return { ask, checking, start, answer };
}
