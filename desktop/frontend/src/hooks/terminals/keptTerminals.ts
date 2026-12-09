import { UnclaimedTerminals } from "../../../bridge/commands";
import { type PaneNode, collectTerminals, firstPaneId, makePaneLeaf, makeTerminal, mapPane } from "../../paneTree";
import { pickTerminalLabel } from "../../terminalLabels";
import { collectPersistedTabs, type PersistedPaneNode } from "../../terminals";
import { appendTerminal, nextId } from "./util";

// Terminals the terminal host kept running while lpm was closed or restarting.

/** The terminal ids a saved tree's tabs can take back. */
export function keptIdsOf(tree: PersistedPaneNode | null | undefined): Set<string> {
  return new Set(
    collectPersistedTabs(tree ?? undefined)
      .map((t) => t.keptId)
      .filter((id): id is string => !!id),
  );
}

/**
 * Terminals of the project the host kept that no saved tab came back for (one
 * opened just before quitting, before the tree was saved). Each is handed over
 * once, to get a tab of its own, so a running agent is never left unseen.
 */
export async function claimUnclaimedTerminals(projectName: string, tree: PaneNode | null = null): Promise<string[]> {
  const ids = await UnclaimedTerminals(projectName).catch(() => [] as string[]);
  if (!Array.isArray(ids)) return [];
  // A tab a peer opened here comes back by its own id, not as a kept one.
  const held = new Set(tree ? collectTerminals(tree).map((t) => t.id) : []);
  return ids.filter((id) => !held.has(id));
}

/** `tree` with a tab for each of `ids` behind its first pane's, or a pane of them. */
export function withTabsFor(ids: string[], tree: PaneNode | null): PaneNode {
  const paneId = tree ? firstPaneId(tree) : nextId("pane");
  let next: PaneNode = tree ?? makePaneLeaf(paneId, []);
  for (const id of ids) {
    const tab = makeTerminal(id, pickTerminalLabel(next));
    next = mapPane(next, paneId, (pane) => appendTerminal(pane, tab, true));
  }
  return next;
}
