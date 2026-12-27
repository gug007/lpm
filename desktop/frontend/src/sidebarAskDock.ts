import { foldedNames, FOLDS_ATTR } from "./sidebarAgentEdges";
import type { SidebarAgentRow } from "./sidebarAgents";

/** An agent in the project list that waits on the user, or stopped on a problem. */
export interface SidebarAsk {
  id: string;
  project: string;
  /** The project as the sidebar names it. */
  label: string;
  agent: SidebarAgentRow;
}

export type ListEnd = "above" | "below";

export const LIST_ENDS: ListEnd[] = ["above", "below"];

/** The ids of the asks past each end of the list. */
export type AsksOutOfView = Record<ListEnd, string[]>;

/** Marks an agent's line together with the question under it. */
export const AGENT_BLOCK_ATTR = "data-agent-block";

const waitedSince = (ask: SidebarAsk) => ask.agent.since ?? Number.MAX_SAFE_INTEGER;

type ListedAgents = [
  projects: readonly { name: string }[],
  agentsOf: (project: string) => readonly SidebarAgentRow[],
  labelOf: (project: string) => string,
  onScreen: string | null,
];

function agentsNeedingYou(
  state: SidebarAgentRow["state"],
  [projects, agentsOf, labelOf, onScreen]: ListedAgents,
): SidebarAsk[] {
  return projects
    .flatMap(({ name }) =>
      agentsOf(name)
        .filter(
          (agent) =>
            agent.state === state &&
            agent.seenAt === undefined &&
            (agent.terminalId === null || agent.terminalId !== onScreen),
        )
        .map((agent) => ({ id: `${name}\n${agent.key}`, project: name, label: labelOf(name), agent })),
    )
    .sort((a, b) => waitedSince(a) - waitedSince(b));
}

/** The agents waiting on the user, longest wait first. One whose tab is on
 *  screen is left out: its question is already in front of them. */
export const sidebarAsks = (...listed: ListedAgents): SidebarAsk[] => agentsNeedingYou("needs-you", listed);

/** The agents stopped on a problem nobody has looked at, longest first, bar
 *  the one on screen. */
export const sidebarProblems = (...listed: ListedAgents): SidebarAsk[] => agentsNeedingYou("error", listed);

/** Where the list shows an ask: its agent's line and question, else the row its
 *  project is folded away under. */
export function askRow(list: HTMLElement, { project, agent }: SidebarAsk): HTMLElement | null {
  for (const rows of list.querySelectorAll<HTMLElement>("[data-agent-rows]")) {
    if (rows.dataset.agentRows !== project) continue;
    for (const block of rows.querySelectorAll<HTMLElement>(`[${AGENT_BLOCK_ATTR}]`)) {
      if (block.getAttribute(AGENT_BLOCK_ATTR) === agent.key) return block;
    }
  }
  const folding = [...list.querySelectorAll<HTMLElement>(`[${FOLDS_ATTR}]`)];
  return folding.find((row) => foldedNames(row).includes(project)) ?? null;
}

// Rows land on fractions of a pixel.
const SLACK = 1;

/** Reads each ask's row against the list's own box. One counts as gone once any
 *  of it is cut off, since the answers sit at its bottom; one too tall to ever
 *  show whole, once its middle has left. */
export function asksOutOfView(list: HTMLElement, asks: readonly SidebarAsk[]): AsksOutOfView {
  const out: AsksOutOfView = { above: [], below: [] };
  if (asks.length === 0) return out;
  const box = list.getBoundingClientRect();
  for (const ask of asks) {
    const rect = askRow(list, ask)?.getBoundingClientRect();
    if (!rect || rect.height === 0) continue;
    const tall = rect.height > box.bottom - box.top;
    const middle = rect.top + rect.height / 2;
    if ((tall ? middle : rect.top + SLACK) < box.top) out.above.push(ask.id);
    else if ((tall ? middle : rect.bottom - SLACK) > box.bottom) out.below.push(ask.id);
  }
  return out;
}

/** What waits at one end of the list. */
export interface AskDock {
  end: ListEnd;
  ask: SidebarAsk;
  /** Where `ask` comes among the asks past this end. */
  index: number;
  count: number;
  /** Whether it shows the question whole, or says who asks in one line. */
  open: boolean;
  /** The ask after this one, back to the first past the last. */
  next: string;
  /** How many agents stopped on a problem past this end too, for which a
   *  question keeps the place. */
  problems?: number;
}

/** Names the agents a docked question keeps from showing. */
export const problemsText = (count: number, end: ListEnd): string =>
  `${count === 1 ? "1 agent" : `${count} agents`} stopped on a problem further ${end === "above" ? "up" : "down"}`;

/** The docks for the asks past each end. One end opens at a time: the one
 *  holding `current`, else the one with the longest wait. */
export function askDocks(
  asks: readonly SidebarAsk[],
  out: AsksOutOfView,
  current: string | null,
  folded: boolean,
): AskDock[] {
  const past = asks.filter((ask) => out.above.includes(ask.id) || out.below.includes(ask.id));
  const shown = past.find((ask) => ask.id === current) ?? past[0];
  return LIST_ENDS.flatMap((end) => {
    const here = past.filter((ask) => out[end].includes(ask.id));
    if (here.length === 0) return [];
    const index = Math.max(here.indexOf(shown), 0);
    return [
      {
        end,
        ask: here[index],
        index,
        count: here.length,
        open: !folded && here[index] === shown,
        next: here[(index + 1) % here.length].id,
      },
    ];
  });
}
