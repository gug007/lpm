import { withPageTabs } from "../../pageTabs";
import type { TerminalInstance } from "../../paneTree";
import { savedPinnedFirst } from "../../pinnedTabs";
import { collectPersistedTabs, getProjectTerminals, type PersistedPaneNode, type PersistedTab } from "../../terminals";
import { legacyEntriesToTree } from "./persistedTree";

/** A project's saved tabs, shown by name until their terminals are back. */
export interface RestoringTabs {
  /** Stand-ins, in strip order; their ids are only good here. */
  tabs: TerminalInstance[];
  activeId: string | null;
  /** The ones whose terminal is back. */
  ready: ReadonlySet<string>;
}

export function savedTreeOf(projectName: string): PersistedPaneNode | null {
  const saved = getProjectTerminals(projectName);
  const tree = withPageTabs(projectName, saved.panes ?? legacyEntriesToTree(saved.terminals));
  return tree && savedPinnedFirst(tree);
}

const standInId = (index: number) => `saved-${index}`;

function standInFor(tab: PersistedTab, index: number): TerminalInstance {
  const { label, sessionTitle, sessionTitleSource, forkOf, pinned, emoji, color } = tab;
  return {
    ...(tab.page ?? { label, sessionTitle, sessionTitleSource, forkOf, pinned, emoji, color }),
    id: standInId(index),
  };
}

function activeTabOf(tree: PersistedPaneNode, path: number[] | undefined): PersistedTab | undefined {
  let node = tree;
  for (const step of path ?? []) node = (step === 1 ? node.b : node.a) ?? node;
  while (node.kind !== "leaf" && node.a) node = node.a;
  return node.activeServiceName ? undefined : node.tabs?.[node.activeTabIdx ?? 0];
}

/** Null when the tree has no tabs to bring back. */
export function restoringTabsOf(tree: PersistedPaneNode | null, focusedPath?: number[]): RestoringTabs | null {
  const saved = collectPersistedTabs(tree ?? undefined);
  if (!tree || saved.length === 0) return null;
  const active = activeTabOf(tree, focusedPath);
  return {
    tabs: saved.map(standInFor),
    activeId: active ? standInId(saved.indexOf(active)) : null,
    ready: new Set(saved.flatMap((tab, i) => (tab.page ? [standInId(i)] : []))),
  };
}

export function withTabReady(restoring: RestoringTabs | null, index: number): RestoringTabs | null {
  if (!restoring?.tabs[index]) return restoring;
  return { ...restoring, ready: new Set(restoring.ready).add(standInId(index)) };
}
