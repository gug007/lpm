import { findAction } from "./actionTree";
import { collectLayoutTabs, type SavedLayoutNode, type SavedLayoutTab } from "./savedLayouts";
import { ALL_SERVICES } from "./paneTree";
import { detectAICLI } from "./slashCommands";
import type { ActionInfo } from "./types";

export interface StarterLayout {
  id: string;
  name: string;
  description: string;
  root: SavedLayoutNode;
}

interface StarterOptions {
  /** The tab that opens an agent here; null when none is installed. */
  agent: SavedLayoutTab | null;
  /** An agent is open already, and goes into the main pane in place of a new one. */
  agentOpen: boolean;
  /** The project's running services, by name. */
  services: readonly string[];
}

const SHELL: SavedLayoutTab = { label: "Terminal" };

const pane = (...tabs: SavedLayoutTab[]): SavedLayoutNode => ({ kind: "leaf", tabs, activeTabIdx: 0 });

const split = (direction: "row" | "col", ratio: number, a: SavedLayoutNode, b: SavedLayoutNode): SavedLayoutNode => ({
  kind: "split",
  direction,
  ratio,
  a,
  b,
});

export function hasAgentOpen(current: SavedLayoutNode | null, actions: readonly ActionInfo[]): boolean {
  if (!current) return false;
  return collectLayoutTabs(current).some(
    (tab) => tab.agent || (tab.actionName && detectAICLI(findAction(actions, tab.actionName)?.cmd)),
  );
}

/** The arrangements offered before anything is saved. The first pane is the
 *  agent's: whatever is open already moves into it. */
export function starterLayouts({ agent, agentOpen, services }: StarterOptions): StarterLayout[] {
  const main = agent && !agentOpen ? pane(agent) : pane();
  const second = pane(agent ?? SHELL);
  const grid: StarterLayout = {
    id: "grid",
    name: "Grid of four",
    description: agent ? "Two agents and two terminals" : "Four terminals",
    root: split("col", 0.5, split("row", 0.5, main, second), split("row", 0.5, pane(SHELL), pane(SHELL))),
  };
  if (!agent) return [grid];
  const logs: SavedLayoutNode | null =
    services.length > 0
      ? { kind: "leaf", tabs: [], activeTabIdx: 0, service: services.length > 1 ? ALL_SERVICES : services[0] }
      : null;
  return [
    { id: "two-agents", name: "Two agents", description: "Two agents side by side", root: split("row", 0.5, main, second) },
    {
      id: "agent-logs",
      name: logs ? "Agent and logs" : "Agent and shells",
      description: logs ? "Service logs and a terminal beside an agent" : "Two terminals beside an agent",
      root: split("row", 0.64, main, split("col", 0.5, logs ?? pane(SHELL), pane(SHELL))),
    },
    grid,
  ];
}
