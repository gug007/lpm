// A project's open pull requests, as pull_request_list.rs reads them.
import { MACHINE } from "./machineWords";
import { peerLacks } from "./peer/lacks";
import { isPeerName } from "./peer/markers";
import type { ChecksSummary } from "./prChecks";
import { nestPulls, type NestedPull, type PullStack } from "./pullStacks";
import type { PrReview } from "./types";

// What keeps a site's CLI from asking it anything on a computer.
export type CliProblem = "noCli" | "signedOut";
export type PullsProblem = "notOnGitHub" | "gitLab" | CliProblem;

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
  /** Its place among the ones built on one another. Absent when it stands alone,
   *  and from a paired computer whose lpm is older. */
  stack?: PullStack;
  /** Where its review stands. Absent when nobody was asked or has reviewed, and
   *  from a paired computer whose lpm is older. */
  review?: PrReview;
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
  /** `contents` names what a file was and is now: the same until either
   *  changes. Absent from a paired computer whose lpm is older, as is `mine`. */
  files: { path: string; status: string; oldPath?: string; contents?: string }[];
  mine?: boolean;
}

/** Who opened a pull request, from where to where, and its description. */
export interface PullAbout {
  author: string;
  /** Unix seconds; 0 when it can't be told. */
  createdAt: number;
  head: string;
  base: string;
  body: string;
}

/** `error`, or on a paired computer whose lpm is too old for `command`, that. */
export function pullError(project: string, error: string, command: string, to: string): string {
  return isPeerName(project) && peerLacks(command, error)
    ? `Update lpm on ${MACHINE.otherMachine} to ${to}.`
    : error;
}

export interface PullGroup {
  id: "review" | "mine" | "others";
  label: string;
  rows: NestedPull[];
}

/** Each pull request once, the ones waiting on the user first, and in each group
 *  one built on another under it. */
export function groupPulls(pulls: ProjectPull[]): PullGroup[] {
  const nested = (picked: ProjectPull[]) => nestPulls(picked, pulls);
  const groups: PullGroup[] = [
    { id: "review", label: "Waiting for your review", rows: nested(pulls.filter((p) => p.reviewRequested)) },
    { id: "mine", label: "Yours", rows: nested(pulls.filter((p) => p.mine && !p.reviewRequested)) },
    { id: "others", label: "Everyone else's", rows: nested(pulls.filter((p) => !p.mine && !p.reviewRequested)) },
  ];
  return groups.filter((g) => g.rows.length > 0);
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
