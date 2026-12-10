import { useCallback, useRef, useState } from "react";
import { AgentCheckpointPlan, AgentCheckpointRestore } from "../../bridge/commands";
import { toast } from "../notifications/toast";
import type { ToastAction } from "../notifications/types";
import { messageOf, tellAgentText, undoneLabel, type UndoPlan, type UndoTarget } from "./undoTurn";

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

/** Undoes the turn as `plan` says it can be. `tell` puts a line for the agent in the composer. */
export async function undoTurn({ target, plan }: UndoAsk, tell?: (text: string) => void): Promise<boolean> {
  const id = toast.loading(plan.applies ? "Undoing the turn…" : "Rewinding files…");
  try {
    const done = await AgentCheckpointRestore(target.projectName, target.terminalId, target.checkpoint, !plan.applies);
    const { prompt } = target;
    const told: ToastAction[] = tell && prompt ? [{ label: "Tell the agent", onClick: () => tell(tellAgentText(prompt)) }] : [];
    toast.success(undoneLabel(plan), {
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
      const plan = await AgentCheckpointPlan(target.projectName, target.terminalId, target.checkpoint, null);
      setAsk({ target, plan });
      return true;
    } catch (error) {
      toast.error(messageOf(error));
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
