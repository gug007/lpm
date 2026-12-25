import { useEffect, useMemo, useRef, useState } from "react";
import { losesNothing, unchangedSince, type CopyChecks } from "../copyCheck";
import { agentBusy } from "../sidebarAgents";
import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";
import { useCopyChecks } from "./useCopyChecks";

const busyIn = (names: ReadonlySet<string>) =>
  useAppStore.getState().projects.some((p) => names.has(p.name) && agentBusy(p));

// The checks behind a delete of several copies. For ones offered because they've
// merged, `safe` once each is found merged with nothing left in it, and
// `confirmSafe` looks at them once more before they go: only the project on
// screen is watched for changes, so work begun meanwhile shows no other way.
export function useMergedRemoval(
  copies: ProjectInfo[],
  { open, merged, onConfirm }: { open: boolean; merged: boolean; onConfirm: () => void },
): { checks: CopyChecks; safe: boolean; confirming: boolean; confirmSafe: () => void } {
  const { checks, recheck } = useCopyChecks(copies, { on: open, expectMerged: merged });
  const key = copies.map((p) => p.name).join("\n");
  const names = useMemo(() => new Set(key.split("\n")), [key]);
  const watching = open && merged;
  const busy = useAppStore((s) => watching && s.projects.some((p) => names.has(p.name) && agentBusy(p)));
  const safe = watching && !busy && copies.length > 0 && copies.every((p) => losesNothing(checks.get(p.root)));

  const [confirming, setConfirming] = useState(false);
  const attempt = useRef(0);
  useEffect(() => {
    setConfirming(false);
    return () => {
      attempt.current += 1;
    };
  }, [open, key]);

  const confirmSafe = () => {
    const mine = ++attempt.current;
    setConfirming(true);
    void unchangedSince(copies, checks).then((unchanged) => {
      if (mine !== attempt.current) return;
      setConfirming(false);
      if (unchanged && !busyIn(names)) onConfirm();
      else recheck();
    });
  };
  return { checks, safe, confirming, confirmSafe };
}
