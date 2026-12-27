import { create } from "zustand";

// Quick actions still going, by the key of their button (actionRunMarks.ts
// has how the ended ones went).
export interface LiveRun {
  label: string;
  startedAt: number;
  // Brings its card back, while that is closed. A run without one has its card
  // up, and its button waits for it.
  reopen?: () => void;
}

interface ActionRunsState {
  runs: Record<string, LiveRun>;
}

export const useActionRuns = create<ActionRunsState>(() => ({ runs: {} }));

export function setLiveRun(key: string, run: LiveRun) {
  useActionRuns.setState((s) => ({ runs: { ...s.runs, [key]: run } }));
}

export function endLiveRun(key: string) {
  if (!useActionRuns.getState().runs[key]) return;
  useActionRuns.setState((s) => {
    const runs = { ...s.runs };
    delete runs[key];
    return { runs };
  });
}

/** Whether the action's run has its card up, so its button does nothing. */
export const useRunOnScreen = (key: string): boolean =>
  useActionRuns((s) => !!s.runs[key] && !s.runs[key].reopen);

/** A run going on with its card closed, for a button or one of its menu's items. */
export function useRunBehind(keys: readonly string[]): { key: string; run: LiveRun } | null {
  const key = useActionRuns((s) => keys.find((k) => s.runs[k]?.reopen));
  const run = useActionRuns((s) => (key ? s.runs[key] : undefined));
  return key && run ? { key, run } : null;
}
