import type { PaneNode, TerminalInstance } from "./paneTree";
import type { PersistedPaneNode } from "./terminals";

// A pane's pinned tabs stand together at the front of its strip. The order is
// put right as a tree is taken on (useTreeCore, savedTreeOf), so a pin, a drop, a
// phone's reorder or a tab moved between panes can't leave one among the others.

/** The same tabs, pinned ones first; the same array when they already are. */
export function pinnedFirst<T>(tabs: T[], isPinned: (tab: T) => boolean = (t) => !!(t as { pinned?: boolean }).pinned): T[] {
  let rest = false;
  for (const tab of tabs) {
    if (!isPinned(tab)) rest = true;
    else if (rest) return [...tabs.filter(isPinned), ...tabs.filter((t) => !isPinned(t))];
  }
  return tabs;
}

export const pinnedCount = (tabs: readonly TerminalInstance[]): number => tabs.filter((t) => t.pinned).length;

/** Where a tab dropped at `index` of a pane's strip comes to rest. */
export function landingIndex(tabs: readonly TerminalInstance[], pinned: boolean, index: number): number {
  const front = pinnedCount(tabs);
  return pinned ? Math.min(index, front) : Math.max(index, front);
}

/** The tree with every pane's pinned tabs first, the tab in front still in front. */
export function withPinnedFirst(node: PaneNode): PaneNode {
  if (node.kind === "split") {
    const a = withPinnedFirst(node.a);
    const b = withPinnedFirst(node.b);
    return a === node.a && b === node.b ? node : { ...node, a, b };
  }
  const tabs = pinnedFirst(node.tabs);
  if (tabs === node.tabs) return node;
  const inFront = node.tabs[node.activeTabIdx];
  return { ...node, tabs, activeTabIdx: inFront ? tabs.indexOf(inFront) : node.activeTabIdx };
}

/** The same for a saved tree, from before pinned tabs moved to the front. */
export function savedPinnedFirst(node: PersistedPaneNode): PersistedPaneNode {
  if (node.kind !== "leaf") {
    return { ...node, ...(node.a ? { a: savedPinnedFirst(node.a) } : {}), ...(node.b ? { b: savedPinnedFirst(node.b) } : {}) };
  }
  if (!node.tabs) return node;
  const tabs = pinnedFirst(node.tabs, (tab) => !!(tab.page ?? tab).pinned);
  if (tabs === node.tabs) return node;
  const inFront = node.tabs[node.activeTabIdx ?? 0];
  return { ...node, tabs, activeTabIdx: inFront ? tabs.indexOf(inFront) : node.activeTabIdx };
}
