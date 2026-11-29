import { useEffect } from "react";
import { create } from "zustand";
import { RunAfterArm, RunAfterList, RunAfterTake } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import type { ActionInfo } from "../types";
import { shortName } from "../runAfter/options";
import { waitKey, type RunAfterOption, type RunAfterWait } from "../runAfter/types";

// Every window's copy of the waits (run_after.rs owns the list), and the one
// being set up: an action whose questions are asked before it starts waiting.

export interface RunAfterArming {
  project: string;
  action: ActionInfo;
  option: RunAfterOption;
  /** Answers to start from: the ones a wait being replaced was given. */
  initial?: Record<string, string>;
}

interface RunAfterState {
  waits: Record<string, RunAfterWait>;
  arming: RunAfterArming | null;
  setWaits: (list: RunAfterWait[]) => void;
  setArming: (arming: RunAfterArming | null) => void;
}

export const useRunAfter = create<RunAfterState>((set) => ({
  waits: {},
  arming: null,
  setWaits: (list) => set({ waits: Object.fromEntries(list.map((w) => [waitKey(w.project, w.action), w])) }),
  setArming: (arming) => set({ arming }),
}));

export function useRunAfterWait(project: string, action: string): RunAfterWait | undefined {
  useEffect(watchRunAfter, []);
  return useRunAfter((s) => s.waits[waitKey(project, action)]);
}

let watching = false;

/** Keeps this window's copy in step with the list. Once per window. */
export function watchRunAfter(): void {
  if (watching) return;
  watching = true;
  const set = (list: RunAfterWait[] | null) => useRunAfter.getState().setWaits(list ?? []);
  try {
    EventsOn("run-after-changed", set);
    void Promise.resolve(RunAfterList())
      .then(set)
      .catch(() => {});
  } catch {
    watching = false;
  }
}

/** Starts the wait, asking the action's questions first when it has any. */
export function startRunAfter(project: string, action: ActionInfo, option: RunAfterOption, initial?: Record<string, string>) {
  if (action.inputs?.length) {
    useRunAfter.getState().setArming({ project, action, option, initial });
    return Promise.resolve();
  }
  return armRunAfter(project, action, option, {});
}

export function armRunAfter(
  project: string,
  action: ActionInfo,
  option: RunAfterOption,
  inputValues: Record<string, string>,
): Promise<void> {
  const wait: RunAfterWait = {
    ...option,
    project,
    action: action.name,
    actionLabel: shortName(action),
    inputValues,
    armedAt: 0,
    state: null,
  };
  delete wait.disabled;
  return RunAfterArm(wait) as Promise<void>;
}

/** Ends the wait and hands it back, or null when it had already ended. */
export async function takeRunAfter(project: string, action: string): Promise<RunAfterWait | null> {
  return ((await RunAfterTake(project, action)) as RunAfterWait | null) ?? null;
}
