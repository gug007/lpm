import { collectPanes, isTerminalTab, panePath, type PaneNode, type TerminalInstance } from "./paneTree";
import type { PersistedPaneNode } from "./terminals";

// The tabs with no terminal (a browser, files, a mini app…), which are never
// saved with the project: they go when lpm quits. A reload of the main window
// isn't that, so they're noted in sessionStorage, which survives a reload and
// nothing else, and put back where they were in the saved tree.

interface PageTab {
  /** Its pane's place in the tree. */
  path: number[];
  /** Its place among all of the pane's tabs. */
  index: number;
  tab: TerminalInstance;
}

const PREFIX = "lpm.pageTabs.";

function read(key: string): PageTab[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function storedKeys(): string[] {
  try {
    return Object.keys(sessionStorage).filter((key) => key.startsWith(PREFIX));
  } catch {
    return [];
  }
}

export function rememberPageTabs(projectName: string, tree: PaneNode | null): void {
  const pages: PageTab[] = tree
    ? collectPanes(tree).flatMap((pane) => {
        const path = panePath(tree, pane.id) ?? [];
        return pane.tabs.flatMap((tab, index) => (isTerminalTab(tab) ? [] : [{ path, index, tab }]));
      })
    : [];
  try {
    if (pages.length > 0) sessionStorage.setItem(PREFIX + projectName, JSON.stringify(pages));
    else sessionStorage.removeItem(PREFIX + projectName);
  } catch {
    /* storage unavailable: a reload then loses them */
  }
}

export function forgetPageTabs(projectName: string): void {
  rememberPageTabs(projectName, null);
}

export function forgetAllPageTabs(): void {
  for (const key of storedKeys()) sessionStorage.removeItem(key);
}

export function countPageTabs(projectName: string): number {
  return read(PREFIX + projectName).length;
}

/** The browser tabs of one project, or of them all. */
export function browserTabIds(projectName?: string): string[] {
  const keys = projectName === undefined ? storedKeys() : [PREFIX + projectName];
  return keys.flatMap(read).flatMap(({ tab }) => (tab.kind === "browser" ? [tab.id] : []));
}

/** The project's saved tree with its page tabs back in it. The saved tree keeps
 *  every pane, and counts these tabs in its active index, so both still fit. */
export function withPageTabs(projectName: string, saved: PersistedPaneNode | null): PersistedPaneNode | null {
  let tree = saved;
  for (const page of read(PREFIX + projectName)) {
    tree = insert(tree ?? { kind: "leaf", tabs: [], activeTabIdx: 0 }, page, page.path);
  }
  return tree;
}

function insert(node: PersistedPaneNode, page: PageTab, path: number[]): PersistedPaneNode {
  if (node.kind === "leaf") {
    const tabs = [...(node.tabs ?? [])];
    tabs.splice(page.index, 0, { label: page.tab.label, page: page.tab });
    return { ...node, tabs };
  }
  // A path the tree no longer has ends in the nearest pane it does.
  const side = path[0] === 1 && node.b ? "b" : "a";
  const child = node[side];
  return child ? { ...node, [side]: insert(child, page, path.slice(1)) } : node;
}
