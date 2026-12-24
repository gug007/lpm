import { useCallback, useEffect, useRef } from "react";
import { fetchBranchCi } from "../branchCi";
import { checksSummary, summarizeChecks } from "../prChecks";
import { useBranchPr } from "../store/branchPr";
import { useEventListener } from "./useEventListener";
import { useGitChanged } from "./useGitChanged";
import type { CommitChecksInfo, PrCheck, PullRequestInfo } from "../types";

// A lookup younger than this is reused by focus and poll triggers.
export const FRESH_MS = 30_000;
// Background cadence while the pane is on screen: a PR the agent opens from
// the terminal shows up within a minute without hammering the GitHub API.
export const POLL_MS = 60_000;
// While CI checks are running, so the footer turns red or green soon after.
export const CHECKS_POLL_MS = 20_000;
// `gh pr create` pushes first and opens the PR a moment later, and GitHub
// queues a push's checks a moment after it lands; asking the instant the push
// lands finds neither, so a git change waits this long.
export const GIT_CHANGE_DELAY_MS = 5_000;

export interface BranchCi {
  pr: PullRequestInfo | null;
  /** The last pushed commit's checks, while the branch has no open PR. */
  commit: CommitChecksInfo | null;
}

const running = (checks: PrCheck[] | undefined) => summarizeChecks(checks ?? [])?.verdict === "pending";

// The pull request for `branch` in the project at `projectPath`, and while it
// has none open, the checks on the commit it last pushed; refreshed on branch
// change, window focus, git metadata changes and a slow poll while `active` and
// on screen. Null until known, or when there is none.
export function useBranchPullRequest(projectPath: string, branch: string, active = true): BranchCi {
  const entry = useBranchPr((s) => s.entries[projectPath]);
  const setEntry = useBranchPr((s) => s.setEntry);
  const known = entry && entry.branch === branch ? entry : undefined;
  const checkedAtRef = useRef(0);
  checkedAtRef.current = known?.checkedAt ?? 0;
  const asking = useRef<{ branch: string } | null>(null);
  const delayed = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lookup = useCallback(async () => {
    // A lookup under way for the branch just left says nothing about this one.
    if (!projectPath || !branch || asking.current?.branch === branch) return;
    const ask = { branch };
    asking.current = ask;
    const { pr, commit } = await fetchBranchCi(projectPath);
    if (asking.current !== ask) return;
    asking.current = null;
    setEntry(projectPath, { branch, pr, commit, checkedAt: Date.now() });
  }, [projectPath, branch, setEntry]);
  const latestLookup = useRef(lookup);
  latestLookup.current = lookup;

  const pending = (known?.pr && checksSummary(known.pr)?.verdict === "pending") || running(known?.commit?.checks);
  const pollMs = pending ? CHECKS_POLL_MS : POLL_MS;
  const freshMs = Math.min(FRESH_MS, pollMs / 2);

  // A hidden window skips its polls and asks again once it shows.
  const lookupIfStale = useCallback(() => {
    if (document.hidden) return;
    if (Date.now() - checkedAtRef.current >= freshMs) void lookup();
  }, [lookup, freshMs]);

  useEffect(() => {
    if (!active) return;
    lookupIfStale();
    const timer = setInterval(lookupIfStale, pollMs);
    return () => clearInterval(timer);
  }, [active, lookupIfStale, pollMs]);

  useEventListener("focus", lookupIfStale, window, active);
  useEventListener("visibilitychange", lookupIfStale, document, active);

  // Working-tree edits arrive with a file list and say nothing about PRs; a
  // null list is `.git` metadata (commit, push, checkout), which is when one
  // may have appeared.
  const onGitChanged = useCallback(
    (files: string[] | null) => {
      if (files !== null) return;
      if (delayed.current) clearTimeout(delayed.current);
      delayed.current = setTimeout(() => {
        delayed.current = null;
        // A checkout is one of these changes, and by now its branch is the one shown.
        void latestLookup.current();
      }, GIT_CHANGE_DELAY_MS);
    },
    [],
  );
  useGitChanged(projectPath, onGitChanged, active, { catchUp: false });

  useEffect(
    () => () => {
      if (delayed.current) clearTimeout(delayed.current);
    },
    [],
  );

  return { pr: known?.pr ?? null, commit: known?.commit ?? null };
}
