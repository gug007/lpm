import { useEffect, useState } from "react";
import { fixTabs, preferredFixOption, startFix } from "../ciFix";
import { commitHookPrompt, type HookFailure } from "../commitHook";
import type { LaunchpadOption } from "../launchpadAgentActions";

/** A commit a hook stopped, as it was asked for, so it can be tried again. */
export interface StoppedCommit {
  failure: HookFailure;
  message: string;
  files: string[];
  /** Those with only some of their changes in it. */
  partial: ReadonlySet<string>;
  amend: boolean;
  andPush: boolean;
  /** The agent fixing it while the dialog waits for the next try. */
  fixing?: string;
}

export interface CommitHookStop {
  stopped: StoppedCommit | null;
  setStopped: (stopped: StoppedCommit | null) => void;
  clear: () => void;
  fix: LaunchpadOption | null;
  /** Hands what the hook found to the agent. With `stay`, the commit is left to
   *  the person and the failure stays up until they try it again. */
  startFixing: (stay?: boolean) => void;
}

/** The commit dialog's hook failure: shown until the next try, a dismiss or the
 *  dialog closing, with the agent a Fix with … hands it to. */
export function useCommitHookFailure(open: boolean, projectName: string): CommitHookStop {
  const [stopped, setStopped] = useState<StoppedCommit | null>(null);
  useEffect(() => {
    if (!open) setStopped(null);
  }, [open]);
  const fix = stopped ? preferredFixOption(fixTabs(projectName)) : null;
  const startFixing = (stay = false) => {
    if (!stopped || !fix) return;
    startFix(projectName, fix, commitHookPrompt(stopped.failure, { ...stopped, byHand: stay }));
    setStopped(stay ? { ...stopped, fixing: fix.label } : null);
  };
  return { stopped, setStopped, clear: () => setStopped(null), fix, startFixing };
}
