import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { fixTabs, preferredFixOption, startFix } from "../ciFix";
import { toast } from "../notifications/toast";
import { afterMerge } from "../prMergeDone";
import { rereadChecks } from "../stoppedChecks";
import { useAppStore } from "../store/app";
import { usePrMergeWatch } from "../store/prMergeWatch";
import { PR_MERGE_WATCH_EVENT, type PrMergeWatch } from "../types";

// A failed check says so here in place of the push watcher (pr_merge_watch.rs),
// with the same way to get it fixed.
function fixAction({ path, fixPrompt }: PrMergeWatch) {
  const project = fixPrompt ? useAppStore.getState().projects.find((p) => p.root === path) : undefined;
  const agent = project ? preferredFixOption(fixTabs(project.name)) : null;
  if (!project || !agent || !fixPrompt) return undefined;
  return { label: `Fix with ${agent.label}`, onClick: () => startFix(project.name, agent, fixPrompt) };
}

/** Keeps the waits to merge once checks pass current, here and on connected
 *  computers, and says how each ended: merged, or stopped and why. */
export function usePrMergeWatchEvents(): void {
  useEffect(() => {
    const off = EventsOn(PR_MERGE_WATCH_EVENT, (watch: PrMergeWatch) => {
      if (!watch?.path) return;
      usePrMergeWatch.getState().apply(watch);
      if (watch.state === "merged") {
        void afterMerge(watch.path, watch.number, watch.deletedBranch, { base: watch.base });
      }
      if (watch.state === "stopped") {
        toast.error(`Stopped waiting to merge #${watch.number}`, {
          description: watch.reason,
          event: "ci",
          action: fixAction(watch),
        });
        void rereadChecks(watch.path);
      }
    });
    return () => {
      if (typeof off === "function") off();
    };
  }, []);
}
