import type { BoardCard, BoardGroup } from "./boardModel";
import type { OriginStatus } from "./originStatus";
import { prLook } from "./prLook";
import type { SidebarRowLayout } from "./sidebarRowLayout";
import type { ProjectInfo, PullRequestInfo } from "./types";

/** How the board lays its cards out: today's grid, or lanes from what needs
 *  the user to what is done. */
export type BoardLayout = "grid" | "lanes";

/** What is left before a card's work is done: an answer, the agent's own work,
 *  a look and a commit, getting it out, or nothing. */
export type BoardLane = "needs-you" | "working" | "review" | "ship" | "done";

const BOARD_LANES: readonly BoardLane[] = ["needs-you", "working", "review", "ship", "done"];

// Each lane in the colour the app already gives what it holds: amber for a
// question, blue for a finish, then the pull request's own.
export const LANE_LOOK: Record<BoardLane, { label: string; empty: string; tone: string }> = {
  "needs-you": { label: "Needs you", empty: "Nothing waiting", tone: "var(--accent-amber)" },
  working: { label: "Working", empty: "Nothing running", tone: "var(--accent-indigo)" },
  review: { label: "To review", empty: "Nothing to review", tone: "var(--accent-blue)" },
  ship: { label: "To ship", empty: "Nothing to ship", tone: prLook({ state: "OPEN", isDraft: false }).color },
  done: { label: "Done", empty: "Nothing done yet", tone: prLook({ state: "MERGED", isDraft: false }).color },
};

/** A finished card's checkout as the sidebar's rows know it. */
export interface LaneGit {
  pr: PullRequestInfo | null;
  /** Files with changes in the checkout. */
  files: number;
  /** Its branch's standing on origin, once checked. */
  origin?: OriginStatus;
}

/** What a branch with no pull request has left to ship: its commits pushed,
 *  after a pull when origin moved on, or only the user's word that it's done. */
export type ShipStep = "push" | "pull-push" | "done";

export function shipStep(origin: OriginStatus | undefined): ShipStep {
  if (!origin?.branch) return "done";
  if (!origin.hasUpstream) return origin.base ? "push" : "done";
  if (origin.ahead <= 0) return "done";
  return origin.behind > 0 ? "pull-push" : "push";
}

/** The agent's own state first: one that asks or failed needs the user, one at
 *  work is working whatever its branch holds. A finished one goes by its
 *  branch's pull request, or with none by what its checkout still holds, and
 *  is done once the user says so. */
export function boardLaneOf(group: BoardGroup, git: LaneGit, done: boolean): BoardLane {
  if (group === "needs-you" || group === "error") return "needs-you";
  if (group === "working") return "working";
  if (git.origin?.conflicted) return "needs-you";
  if (git.pr?.state === "MERGED") return "done";
  if (git.pr?.state === "OPEN") return "ship";
  if (git.files > 0) return "review";
  return done && shipStep(git.origin) === "done" ? "done" : "ship";
}

export interface LaneCards {
  lane: BoardLane;
  cards: BoardCard[];
}

/** Every lane in order, each with its cards in the board's order. */
export function boardLanes(
  cards: readonly BoardCard[],
  gitOf: (project: ProjectInfo) => LaneGit,
  doneOf: (card: BoardCard) => boolean,
): LaneCards[] {
  const laneOf = new Map(cards.map((card) => [card, boardLaneOf(card.group, gitOf(card.project), doneOf(card))]));
  return BOARD_LANES.map((lane) => ({ lane, cards: cards.filter((card) => laneOf.get(card) === lane) }));
}

/** The cards' layout with what the lanes read added: the branch's pull request,
 *  whose own checks come with it, and the checkout's changes, so the board
 *  looks them up while it shows lanes. */
export function withLaneDetails(row: SidebarRowLayout): SidebarRowLayout {
  return { ...row, lines: [...row.lines, { left: ["changes", "pr"], right: [] }] };
}
