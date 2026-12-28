import { useEffect, useMemo, useRef, useState } from "react";
import { losesNothing, unchangedSince, type CopyChecks } from "../copyCheck";
import { agentBusy } from "../sidebarAgents";
import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";
import { useCopyChecks } from "./useCopyChecks";

const busyIn = (names: ReadonlySet<string>) =>
  useAppStore.getState().projects.some((p) => names.has(p.name) && agentBusy(p));

interface SafeRemovalOptions {
  open: boolean;
  // Offered because their pull requests have merged.
  merged: boolean;
  // Copies this leaves out stay.
  going: ProjectInfo[];
  onConfirm: () => void;
}

// The checks behind a delete of several copies. `safe` once each one going is
// found with nothing in it that isn't somewhere else, and `confirmSafe` looks at
// them once more before they go: only the project on screen is watched for
// changes, so work begun meanwhile shows no other way.
export function useSafeRemoval(
  copies: ProjectInfo[],
  { open, merged, going, onConfirm }: SafeRemovalOptions,
): { checks: CopyChecks; safe: boolean; confirming: boolean; confirmSafe: () => void } {
  const { checks, recheck } = useCopyChecks(copies, { on: open, expectMerged: merged });
  const key = going.map((p) => p.name).join("\n");
  const names = useMemo(() => new Set(key.split("\n")), [key]);
  const busy = useAppStore((s) => open && s.projects.some((p) => names.has(p.name) && agentBusy(p)));
  const safe =
    open && !busy && going.length > 0 && going.every((p) => p.parentName && losesNothing(checks.get(p.root)));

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
    void unchangedSince(going, checks).then((unchanged) => {
      if (mine !== attempt.current) return;
      setConfirming(false);
      if (unchanged && !busyIn(names)) onConfirm();
      else recheck();
    });
  };
  return { checks, safe, confirming, confirmSafe };
}
