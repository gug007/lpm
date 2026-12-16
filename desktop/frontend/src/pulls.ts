// A project's open pull requests, as pull_request_list.rs reads them.
import { MACHINE } from "./machineWords";
import { isPeerName } from "./peer/markers";
import type { ChecksSummary } from "./prChecks";

export type PullsProblem = "notOnGitHub" | "gitLab" | "noCli" | "signedOut";

export interface ProjectPull {
  number: number;
  title: string;
  url: string;
  author: string;
  branch: string;
  isDraft: boolean;
  fromFork: boolean;
  /** Unix seconds. */
  createdAt: number;
  checks: { failed: number; pending: number; passed: number };
  openComments: number;
  // Absent from a paired computer whose lpm is older.
  changedFiles?: number;
  additions?: number;
  deletions?: number;
  reviewRequested: boolean;
  mine: boolean;
  /** The project, this one or a copy of it, that has its branch checked out. */
  checkedOutIn: string | null;
}

export interface ProjectPulls {
  problem: PullsProblem | null;
  /** Newest first. */
  pulls: ProjectPull[];
  /** Every open one, which can be more than `pulls` holds. */
  total: number;
  canCheckOut: boolean;
}

/** What a pull request changes, as pull_request_changes.rs reads it. */
export interface PullChanges {
  base: string;
  head: string;
  files: { path: string; status: string; oldPath?: string }[];
}

/** `error`, or on a paired computer whose lpm is too old for `command`, that. */
export function pullError(project: string, error: string, command: string, to: string): string {
  return isPeerName(project) && error.includes(command) && /not found/i.test(error)
    ? `Update lpm on ${MACHINE.otherMachine} to ${to}.`
    : error;
}

export interface PullGroup {
  id: "review" | "mine" | "others";
  label: string;
  pulls: ProjectPull[];
}

/** Each pull request once, the ones waiting on the user first. */
export function groupPulls(pulls: ProjectPull[]): PullGroup[] {
  const groups: PullGroup[] = [
    { id: "review", label: "Waiting for your review", pulls: pulls.filter((p) => p.reviewRequested) },
    { id: "mine", label: "Yours", pulls: pulls.filter((p) => p.mine && !p.reviewRequested) },
    { id: "others", label: "Everyone else's", pulls: pulls.filter((p) => !p.mine && !p.reviewRequested) },
  ];
  return groups.filter((g) => g.pulls.length > 0);
}

export function reviewsWaiting(list: ProjectPulls | undefined): number {
  return list?.pulls.filter((p) => p.reviewRequested).length ?? 0;
}

/** Null without checks worth showing, as the footer's `checksSummary` has it. */
export function pullChecks({ checks }: ProjectPull): ChecksSummary | null {
  const { failed, pending, passed } = checks;
  if (failed + pending + passed === 0) return null;
  return { verdict: failed > 0 ? "fail" : pending > 0 ? "pending" : "pass", failed, pending, passed };
}

export function openCommentsLabel(count: number): string {
  return `${count} open comment${count === 1 ? "" : "s"}`;
}
