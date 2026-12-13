import { groupIdOf, isPeerToken, membershipMap, nestedDuplicates, type SidebarLayout } from "./components/sidebarLayout";
import { originalProjectName } from "./projectOriginal";
import type { SidebarAgentRow } from "./sidebarAgents";
import { isDuplicate, type ProjectGroup, type ProjectInfo } from "./types";

/** What a board card says its agent is doing: the sidebar's states, with a
 *  finish the user already opened kept apart as seen, and an agent with
 *  nothing going on, or a pinned tab kept while it's quiet, as idle. */
export type BoardGroup = "needs-you" | "error" | "done" | "working" | "seen" | "idle";

export type BoardScope = "project" | "all";
/** What a card's preview shows: its agent's chat, or the last lines of its terminal. */
export type BoardPreviewKind = "chat" | "terminal";

/** The groups from most to least urgent: what waits on the user first, then
 *  what went wrong, then what just landed. */
export const BOARD_GROUPS: readonly BoardGroup[] = ["needs-you", "error", "done", "working", "seen", "idle"];

// Seen and idle share the end, so of two quiet agents the first tab speaks.
const RANK: Record<BoardGroup, number> = { "needs-you": 0, error: 1, done: 2, working: 3, seen: 4, idle: 4 };

/** The shortest and tallest a preview can be, in lines. */
export const PREVIEW_ROWS_MIN = 3;
export const PREVIEW_ROWS_MAX = 40;

export function clampPreviewRows(rows: number): number {
  return Math.min(PREVIEW_ROWS_MAX, Math.max(PREVIEW_ROWS_MIN, Math.round(rows)));
}

/** One project on the board, as the sidebar lists it: an original or a copy,
 *  shown whether or not an agent works in it. */
export interface BoardCard {
  key: string;
  project: ProjectInfo;
  /** Its most urgent agent, which the card speaks for. Null with none. */
  agent: SidebarAgentRow | null;
  /** How many more agents the project has. */
  more: number;
  group: BoardGroup | null;
  /** The copy's parent, while it sits nested there and sorts among its siblings. */
  parent?: string;
}

/** A card with an agent to speak for. */
export type AgentCard = BoardCard & { agent: SidebarAgentRow; group: BoardGroup };

export function hasAgent(card: BoardCard): card is AgentCard {
  return card.agent !== null;
}

/** One project and the copies nested under it, as one stretch of the sidebar,
 *  with the folder it sits in. */
export interface BoardSection {
  key: string;
  folder: { id: string; name: string } | null;
  cards: BoardCard[];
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

/** A project's card, speaking for its most urgent agent; of equals, the first tab. */
export function boardCardOf(project: ProjectInfo, agents: readonly SidebarAgentRow[], parent?: string): BoardCard {
  let agent: SidebarAgentRow | null = null;
  for (const row of agents) if (!agent || RANK[boardGroupOf(row)] < RANK[boardGroupOf(agent)]) agent = row;
  return {
    key: project.name,
    project,
    agent,
    more: Math.max(0, agents.length - 1),
    group: agent ? boardGroupOf(agent) : null,
    ...(parent ? { parent } : {}),
  };
}

/** Every project in the sidebar's order: folders, then each project with the
 *  copies nested under it, copies of copies too. Projects the order doesn't
 *  name yet follow, so none is left off. */
export function boardSections(
  layout: SidebarLayout,
  projects: readonly ProjectInfo[],
  agentsOf: (name: string) => readonly SidebarAgentRow[],
): BoardSection[] {
  const byName = new Map(projects.map((p) => [p.name, p]));
  const nested = nestedDuplicates(layout.groups, [...projects]);
  const membership = membershipMap(layout.groups);
  const placed = new Set<string>();
  const sections: BoardSection[] = [];
  const nest = (cards: BoardCard[], parent: string) => {
    for (const name of nested.get(parent) ?? []) {
      const p = byName.get(name);
      if (!p || placed.has(name)) continue;
      placed.add(name);
      cards.push(boardCardOf(p, agentsOf(name), parent));
      nest(cards, name);
    }
  };
  const add = (name: string, folder: BoardSection["folder"]) => {
    const p = byName.get(name);
    if (!p || placed.has(name)) return;
    placed.add(name);
    const cards = [boardCardOf(p, agentsOf(name))];
    nest(cards, name);
    sections.push({ key: name, folder, cards });
  };
  const loose = (p: ProjectInfo) => !isDuplicate(p, byName) && !membership.has(p.name);
  const seenGroups = new Set<string>();
  const emit = (g: ProjectGroup) => {
    if (seenGroups.has(g.id)) return;
    seenGroups.add(g.id);
    for (const name of g.members) add(name, { id: g.id, name: g.name });
  };
  const groups = new Map(layout.groups.map((g) => [g.id, g]));
  for (const token of layout.order) {
    const id = groupIdOf(token);
    if (id !== null) {
      const g = groups.get(id);
      if (g) emit(g);
    } else if (!isPeerToken(token)) {
      const p = byName.get(token);
      if (p && loose(p)) add(token, null);
    }
  }
  layout.groups.forEach(emit);
  for (const p of projects) if (loose(p)) add(p.name, null);
  for (const p of projects) add(p.name, null);
  return sections;
}

/** Every card on the board, section after section. */
export function boardCardsOf(sections: readonly BoardSection[]): BoardCard[] {
  return sections.flatMap((s) => s.cards);
}

/** Whether a card shows its preview: the user's choice for that card, else
 *  whatever its group is set to. */
export function previewShown(
  card: { key: string; group: BoardGroup | null },
  hidden: readonly BoardGroup[],
  overrides: Readonly<Record<string, boolean>>,
): boolean {
  if (card.group === null) return false;
  return overrides[card.key] ?? !hidden.includes(card.group);
}

/** Where a step from the card at `key` lands, wrapping at either end. */
export function stepCard(cards: readonly BoardCard[], key: string | null, step: 1 | -1): BoardCard | null {
  if (cards.length === 0) return null;
  const at = cards.findIndex((c) => c.key === key);
  if (at < 0) return cards[0];
  return cards[(at + step + cards.length) % cards.length];
}
