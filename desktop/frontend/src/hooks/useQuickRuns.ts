import { useEffect, useRef, useState } from "react";
import type { ActionInfo } from "../types";
import { runState } from "../components/project-detail/runCardPlacement";
import { markActionRun, setActionRunReopen } from "../store/actionRunMarks";
import { endLiveRun, setLiveRun } from "../store/actionRuns";
import { frozenRun, type ActionRunCapture } from "./actionRunCapture";

// A quick action's run, shown in its result card until closed.
export interface ShownRun {
  id: string;
  action: ActionInfo;
  run: ActionRunCapture;
  startedAt: number;
  runKey: string;
  // The answers it ran with, for running its failed tests with the same ones.
  inputValues: Record<string, string>;
  failedOnly?: string;
}

export interface QuickRuns {
  shown: ShownRun | null;
  /** Puts a new run's card up; the one on screen goes behind its button. */
  begin: (run: ShownRun) => void;
  close: () => void;
  /** Whether the action still runs, after bringing its card back. */
  showRunning: (runKey: string) => boolean;
}

const stateOf = (run: ShownRun) => runState(run.run.snapshot().done);

// A project's quick action runs. One card is on screen at a time; behind their
// buttons are the runs whose card was closed while they went on, and the failed
// ones, whose output stays until the action runs again.
export function useQuickRuns(): QuickRuns {
  const [shown, setShown] = useState<ShownRun | null>(null);
  const shownRef = useRef<ShownRun | null>(null);
  const behindRef = useRef(new Map<string, ShownRun>());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const behind = behindRef.current;
    return () => {
      mountedRef.current = false;
      for (const run of [shownRef.current, ...behind.values()]) {
        if (!run) continue;
        run.run.dispose();
        endLiveRun(run.runKey);
        setActionRunReopen(run.runKey, undefined);
      }
      behind.clear();
      shownRef.current = null;
    };
  }, []);

  const show = (run: ShownRun | null) => {
    shownRef.current = run;
    setShown(run);
  };

  const track = (run: ShownRun, onScreen: boolean) =>
    setLiveRun(run.runKey, {
      label: run.action.label,
      startedAt: run.startedAt,
      reopen: onScreen ? undefined : () => reopen(run.runKey),
    });

  const keepFailed = (run: ShownRun) => {
    behindRef.current.set(run.runKey, { ...run, run: frozenRun(run.run) });
    setActionRunReopen(run.runKey, () => reopen(run.runKey));
  };

  const putAway = () => {
    const current = shownRef.current;
    if (!current) return;
    shownRef.current = null;
    const state = stateOf(current);
    if (state === "running") {
      behindRef.current.set(current.runKey, current);
      track(current, false);
    } else if (state === "failed") {
      keepFailed(current);
    } else {
      current.run.dispose();
    }
  };

  const forget = (runKey: string) => {
    behindRef.current.get(runKey)?.run.dispose();
    behindRef.current.delete(runKey);
    setActionRunReopen(runKey, undefined);
  };

  const reopen = (runKey: string) => {
    const run = behindRef.current.get(runKey);
    if (!run) return;
    behindRef.current.delete(runKey);
    if (stateOf(run) === "running") track(run, true);
    else setActionRunReopen(runKey, undefined);
    putAway();
    show(run);
  };

  // The button keeps how the run ended once its card has closed.
  const settle = (run: ShownRun) => {
    const onScreen = shownRef.current?.id === run.id;
    if (!onScreen && behindRef.current.get(run.runKey)?.id !== run.id) return;
    endLiveRun(run.runKey);
    const { done, endedAt } = run.run.snapshot();
    const state = runState(done);
    if (state !== "stopped") markActionRun(run.runKey, state === "passed", endedAt);
    if (onScreen) return;
    if (state === "failed") keepFailed(run);
    else forget(run.runKey);
  };

  const begin = (run: ShownRun) => {
    // A run that resolves after the view is gone has no card to feed.
    if (!mountedRef.current) {
      run.run.dispose();
      return;
    }
    putAway();
    forget(run.runKey);
    show(run);
    track(run, true);
    const off = run.run.subscribe(() => check());
    const check = () => {
      if (stateOf(run) === "running") return;
      off();
      settle(run);
    };
    check();
  };

  return {
    shown,
    begin,
    close: () => {
      putAway();
      show(null);
    },
    showRunning: (runKey) => {
      if (shownRef.current?.runKey === runKey && stateOf(shownRef.current) === "running") return true;
      const run = behindRef.current.get(runKey);
      if (!run || stateOf(run) !== "running") return false;
      reopen(runKey);
      return true;
    },
  };
}
