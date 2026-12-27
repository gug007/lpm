import { originalProjectName } from "./projectOriginal";
import type { SidebarAgentRow } from "./sidebarAgents";
import type { TerminalTargetInfo } from "./store/terminalTargets";
import type { ProjectInfo } from "./types";

/** What a board card says its agent is doing: the sidebar's states, with a
 *  finish the user already opened kept apart as seen, and an agent with
 *  nothing going on, or a pinned tab kept while it's quiet, as idle. */
export type BoardGroup = "needs-you" | "error" | "done" | "working" | "seen" | "idle";

export type BoardScope = "project" | "all";
export type BoardSort = "status" | "manual";
/** What a card's preview shows: its agent's chat, or the last lines of its terminal. */
export type BoardPreviewKind = "chat" | "terminal";

/** The groups in the order a board sorted by status shows them: what waits on
 *  the user first, then what went wrong, then what just landed. */
export const BOARD_GROUPS: readonly BoardGroup[] = ["needs-you", "error", "done", "working", "seen", "idle"];

// Seen and idle share the end, in the sidebar's order, so a card that goes
// quiet after it was seen stays where it is.
const RANK: Record<BoardGroup, number> = { "needs-you": 0, error: 1, done: 2, working: 3, seen: 4, idle: 4 };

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

export function boardGroupOf(row: SidebarAgentRow): BoardGroup {
  if (row.quiet || row.state === "idle") return "idle";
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

const NO_TABS: ReadonlySet<string> = new Set();

/** The open tabs whose agent was quit, by terminal id: plain shells again. */
export function endedAgentTabs(byProject: Readonly<Record<string, readonly TerminalTargetInfo[]>>): ReadonlySet<string> {
  return new Set(Object.values(byProject).flatMap((targets) => targets.filter((t) => t.ended).map((t) => t.id)));
}

// Of those waiting on the user, the longest wait comes first, so a new question
// joins at the end and moves none of the others.
const waitedSince = ({ group, agent }: BoardCard) =>
  group === "needs-you" ? (agent.since ?? Number.MAX_SAFE_INTEGER) : 0;

/** One card per agent the sidebar lists, idle ones too, in the sidebar's
 *  order, or most urgent first when sorted by status. A tab in `ended` has no
 *  agent left to show, only the finish it last reported, so it gets no card. */
export function boardCards(
  projects: readonly ProjectInfo[],
  agentsOf: (name: string) => readonly SidebarAgentRow[],
  sort: BoardSort,
  ended: ReadonlySet<string> = NO_TABS,
): BoardCard[] {
  const cards = projects.flatMap((project) =>
    agentsOf(project.name)
      .filter((agent) => !agent.terminalId || !ended.has(agent.terminalId))
      .map((agent) => ({
        key: boardCardKey(project.name, agent.key),
        project,
        agent,
        group: boardGroupOf(agent),
      })),
  );
  // Stable, so cards within the other groups keep the sidebar's order.
  if (sort === "status") cards.sort((a, b) => RANK[a.group] - RANK[b.group] || waitedSince(a) - waitedSince(b));
  return cards;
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
