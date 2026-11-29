import { useEffect, useMemo, useState } from "react";
import { BackgroundActionRuns } from "../../bridge/commands";
import { runAfterOptions, type ActionRun } from "../runAfter/options";
import type { RunAfterOption } from "../runAfter/types";
import { useAppStore } from "../store/app";
import { useBranchPr } from "../store/branchPr";
import { useTerminalTitles } from "../store/terminalTitles";

const NO_TITLES: Record<string, string> = {};
// An open menu asks again this often, so a run that ended isn't offered.
const RUNS_REFRESH_MS = 2_000;

// What `action` in the project can wait for right now: its branch's CI, agents
// at work in its tabs, and its other actions running in the background.
export function useRunAfterOptions(projectName: string, projectRoot: string, action: string): RunAfterOption[] {
  const project = useAppStore((s) => s.projects.find((p) => p.name === projectName));
  const ci = useBranchPr((s) => s.entries[projectRoot]);
  const tabTitles = useTerminalTitles((s) => s.byProject[projectName]) ?? NO_TITLES;
  const [runs, setRuns] = useState<ActionRun[]>([]);

  useEffect(() => {
    let live = true;
    const ask = () =>
      BackgroundActionRuns(projectName)
        .then((list) => {
          if (live) setRuns((list as ActionRun[] | null) ?? []);
        })
        .catch(() => {});
    void ask();
    const timer = setInterval(ask, RUNS_REFRESH_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [projectName]);

  return useMemo(
    () =>
      project
        ? runAfterOptions({ project, action, ci, tabTitles, runs, now: Date.now() })
        : [],
    [project, action, ci, tabTitles, runs],
  );
}
