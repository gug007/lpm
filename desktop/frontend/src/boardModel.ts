import { originalProjectName } from "./projectOriginal";
import type { SidebarAgentRow } from "./sidebarAgents";
import type { ProjectInfo } from "./types";

/** What a board card says its agent is doing: the sidebar's states, with a
 *  finish the user already opened kept apart as seen. */
export type BoardGroup = "needs-you" | "error" | "done" | "working" | "seen";

export type BoardScope = "project" | "all";
export type BoardSort = "status" | "manual";
/** What a card's preview shows: its agent's chat, or the last lines of its terminal. */
export type BoardPreviewKind = "chat" | "terminal";

/** The groups in the order a board sorted by status shows them: what waits on
 *  the user first, then what went wrong, then what just landed. */
export const BOARD_GROUPS: readonly BoardGroup[] = ["needs-you", "error", "done", "working", "seen"];

const RANK = Object.fromEntries(BOARD_GROUPS.map((group, i) => [group, i])) as Record<BoardGroup, number>;

/** The shortest and tallest a preview can be, in lines. */
export const PREVIEW_ROWS_MIN = 3;
export const PREVIEW_ROWS_MAX = 40;

export function clampPreviewRows(rows: number): number {
  return Math.min(PREVIEW_ROWS_MAX, Math.max(PREVIEW_ROWS_MIN, Math.round(rows)));
}

export interface BoardCard {
  key: string;
  project: ProjectInfo;
  agent: SidebarAgentRow;
  group: BoardGroup;
}

/** Null for a row with nothing going on: an idle agent, or a pinned tab kept
 *  listed while it is quiet. Those wait in the board's idle fold. */
export function boardGroupOf(row: SidebarAgentRow): BoardGroup | null {
  if (row.quiet || row.state === "idle") return null;
  if (row.seenAt !== undefined) return "seen";
  return row.state;
}

/** The projects a board covers: every one, or one original and every
 *  duplicate of it. */
export function boardProjects(
  projects: readonly ProjectInfo[],
  original: string | null,
  scope: BoardScope,
): ProjectInfo[] {
  if (scope === "all" || !original) return [...projects];
  return projects.filter((p) => originalProjectName(p.name, projects) === original);
}

/** One card per agent with something to show, in the sidebar's order, or most
 *  urgent first when sorted by status. Projects with no such agent come back
 *  apart, for the idle fold. */
export function boardCards(
  projects: readonly ProjectInfo[],
  agentsOf: (name: string) => readonly SidebarAgentRow[],
  sort: BoardSort,
): { cards: BoardCard[]; idle: ProjectInfo[] } {
  const cards: BoardCard[] = [];
  const idle: ProjectInfo[] = [];
  for (const project of projects) {
    const before = cards.length;
    for (const agent of agentsOf(project.name)) {
      const group = boardGroupOf(agent);
      if (group) cards.push({ key: boardCardKey(project.name, agent.key), project, agent, group });
    }
    if (cards.length === before) idle.push(project);
  }
  // Stable, so cards within a group keep the sidebar's order.
  if (sort === "status") cards.sort((a, b) => RANK[a.group] - RANK[b.group]);
  return { cards, idle };
}

function boardCardKey(project: string, agentKey: string): string {
  return `${project}\u0000${agentKey}`;
}

/** Whether a card shows its preview: the user's choice for that card, else
 *  whatever its group is set to. */
export function previewShown(
  card: Pick<BoardCard, "key" | "group">,
  hidden: readonly BoardGroup[],
  overrides: Readonly<Record<string, boolean>>,
): boolean {
  return overrides[card.key] ?? !hidden.includes(card.group);
}

/** Where a step from the card at `key` lands, wrapping at either end. */
export function stepCard(cards: readonly BoardCard[], key: string | null, step: 1 | -1): BoardCard | null {
  if (cards.length === 0) return null;
  const at = cards.findIndex((c) => c.key === key);
  if (at < 0) return cards[0];
  return cards[(at + step + cards.length) % cards.length];
}
