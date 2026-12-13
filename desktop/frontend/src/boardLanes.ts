import type { BoardCard, BoardGroup } from "./boardModel";
import { prLook } from "./prLook";
import type { SidebarRowLayout } from "./sidebarRowLayout";
import type { ProjectInfo, PullRequestInfo } from "./types";

/** How the board lays its cards out: today's grid, or lanes from what needs
 *  the user to what has shipped. */
export type BoardLayout = "grid" | "lanes";

/** What is left before a card's work ships: an answer, the agent's own work,
 *  a look and a commit, the pull request, or only cleaning up. */
export type BoardLane = "needs-you" | "working" | "review" | "pr" | "merged";

const BOARD_LANES: readonly BoardLane[] = ["needs-you", "working", "review", "pr", "merged"];

// Each lane in the colour the app already gives what it holds: amber for a
// question, blue for a finish, then the pull request's own.
export const LANE_LOOK: Record<BoardLane, { label: string; empty: string; tone: string }> = {
  "needs-you": { label: "Needs you", empty: "Nothing waiting", tone: "var(--accent-amber)" },
  working: { label: "Working", empty: "Nothing running", tone: "var(--accent-indigo)" },
  review: { label: "Ready to review", empty: "Nothing to review", tone: "var(--accent-blue)" },
  pr: { label: "In review", empty: "No open pull requests", tone: prLook({ state: "OPEN", isDraft: false }).color },
  merged: { label: "Merged", empty: "Nothing merged", tone: prLook({ state: "MERGED", isDraft: false }).color },
};

/** The agent's own state first: one that asks or failed needs the user, one at
 *  work is working whatever its branch holds. A finished one goes by its
 *  branch's pull request. */
export function boardLaneOf(group: BoardGroup, pr: PullRequestInfo | null): BoardLane {
  if (group === "needs-you" || group === "error") return "needs-you";
  if (group === "working") return "working";
  if (pr?.state === "MERGED") return "merged";
  if (pr?.state === "OPEN") return "pr";
  return "review";
}

export interface LaneCards {
  lane: BoardLane;
  cards: BoardCard[];
}

/** Every lane in order, each with its cards in the board's order. */
export function boardLanes(
  cards: readonly BoardCard[],
  prOf: (project: ProjectInfo) => PullRequestInfo | null,
): LaneCards[] {
  const laneOf = new Map(cards.map((card) => [card, boardLaneOf(card.group, prOf(card.project))]));
  return BOARD_LANES.map((lane) => ({ lane, cards: cards.filter((card) => laneOf.get(card) === lane) }));
}

/** The cards' layout with what the lanes read added: the branch's pull request,
 *  whose own checks come with it, and the checkout's changes, so the board
 *  looks them up while it shows lanes. */
export function withLaneDetails(row: SidebarRowLayout): SidebarRowLayout {
  return { ...row, lines: [...row.lines, { left: ["changes", "pr"], right: [] }] };
}
