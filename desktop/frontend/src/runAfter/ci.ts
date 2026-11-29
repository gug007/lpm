import { summarizeChecks } from "../prChecks";
import type { BranchCiLookup } from "../branchCi";
import { branchChecks } from "./options";

/** What a CI wait has seen, kept on the wait (RunAfterWait.state). */
export interface CiSeen {
  /** Checks were running at some point since it was armed. */
  seenPending: boolean;
  /** The pushed commit followed, when the branch has no open pull request. */
  sha?: string;
}

export type CiReading =
  | { outcome: "wait"; now: string; seen: CiSeen }
  | { outcome: "pass" }
  | { outcome: "fail"; reason: string };

/** Checks still running after this long are taken to be stuck. */
export const CI_GIVE_UP_MS = 6 * 60 * 60 * 1000;

export function ciSeen(state: Record<string, unknown> | null): CiSeen {
  return {
    seenPending: state?.seenPending === true,
    ...(typeof state?.sha === "string" && state.sha ? { sha: state.sha } : {}),
  };
}

function failedNames(lookup: BranchCiLookup): string[] {
  const checks = branchChecks({ pr: lookup.pr, commit: lookup.commit }) ?? [];
  return checks.filter((c) => c.state === "fail").map((c) => c.name);
}

/** How a wait for CI to pass on `branch` stands, given the latest lookup.
 *  Armed while checks run, it runs once they all pass and stops if one fails.
 *  Armed after a failure, that failure is history: it waits for a re-run or a
 *  new push, and goes by how that one ends. A newer push is followed in its
 *  place. */
export function readCi(
  seen: CiSeen,
  lookup: BranchCiLookup,
  branchNow: string | null,
  branch: string,
  waitedMs: number,
): CiReading {
  if (branchNow !== null && branchNow !== branch) {
    return { outcome: "fail", reason: `The checkout moved off ${branch}.` };
  }
  const summary = summarizeChecks(branchChecks({ pr: lookup.pr, commit: lookup.commit }) ?? []);
  const sha = lookup.pr?.state === "OPEN" ? undefined : lookup.commit?.sha;
  // A newer push starts over: until its own checks run, what shows can still be
  // the last push's results.
  const pushed = !!sha && !!seen.sha && sha !== seen.sha;
  const followed = sha ?? seen.sha;
  const next: CiSeen = { seenPending: pushed ? false : seen.seenPending, ...(followed ? { sha: followed } : {}) };
  if (!summary) {
    return { outcome: "wait", now: "Waiting for checks to start", seen: next };
  }
  if (summary.verdict === "pending") {
    if (waitedMs >= CI_GIVE_UP_MS) return { outcome: "fail", reason: "CI was still running after 6 hours." };
    const total = summary.pending + summary.passed + summary.failed;
    return {
      outcome: "wait",
      now: `${total - summary.pending} of ${total} checks done`,
      seen: { ...next, seenPending: true },
    };
  }
  if (summary.verdict === "pass") return { outcome: "pass" };
  if (next.seenPending) {
    const names = failedNames(lookup);
    return {
      outcome: "fail",
      reason: names.length === 1 ? `${names[0]} failed.` : `${summary.failed} checks failed.`,
    };
  }
  return { outcome: "wait", now: `${summary.failed} failed · waiting for a new run`, seen: next };
}
