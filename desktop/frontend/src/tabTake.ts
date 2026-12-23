import { withoutCloseWhenDone } from "./closeWhenDone";
import { paneSpot, restorePane, type PaneSpot } from "./paneSpot";
import {
  collectPanes,
  findPane,
  firstPaneId,
  makePaneLeaf,
  mapPane,
  removePane,
  type PaneLeaf,
  type PaneNode,
  type TerminalInstance,
} from "./paneTree";

/** What was taken out of one pane, and where it sat. */
export interface TakenTabs {
  pane: PaneLeaf;
  /** No longer set to close when done, should they be put back. */
  tabs: { tab: TerminalInstance; idx: number }[];
  /** The pane went with its last tab, from `spot`. */
  gone: boolean;
  spot: PaneSpot | null;
}

const lastTab = (_activeIdx: number, length: number) => Math.max(0, length - 1);

/** `tree` without the tabs in `ids`, wherever they sit, and without any pane
 *  that leaves empty. A pane showing a service stays. Where the tab in view
 *  went, `viewNext` picks the one to show. */
export function takeTabs(
  tree: PaneNode,
  ids: ReadonlySet<string>,
  viewNext = lastTab,
): { next: PaneNode | null; taken: TakenTabs[] } {
  let next: PaneNode | null = tree;
  const taken: TakenTabs[] = [];
  for (const pane of collectPanes(tree)) {
    if (!next) break;
    const tabs = pane.tabs.flatMap((tab, idx) => (ids.has(tab.id) ? [{ tab: withoutCloseWhenDone(tab), idx }] : []));
    if (tabs.length === 0) continue;
    const left = pane.tabs.filter((t) => !ids.has(t.id));
    if (left.length === 0 && !pane.activeServiceName) {
      taken.push({ pane, tabs, gone: true, spot: paneSpot(next, pane.id) });
      next = removePane(next, pane.id);
      continue;
    }
    taken.push({ pane, tabs, gone: false, spot: null });
    const active = pane.tabs[pane.activeTabIdx];
    const kept = active ? left.findIndex((t) => t.id === active.id) : -1;
    next = mapPane(next, pane.id, (p) => ({
      ...p,
      tabs: left,
      activeTabIdx: kept >= 0 ? kept : viewNext(pane.activeTabIdx, left.length),
    }));
  }
  return { next, taken };
}

/** Where focus goes once tabs are taken: nowhere new while its pane is still
 *  there, else to the first pane. */
export function focusAfter(next: PaneNode | null, focused: string | null): string | null | undefined {
  if (!next) return null;
  return focused && findPane(next, focused) ? undefined : firstPaneId(next);
}

function putBackIn(pane: PaneLeaf, { pane: was, tabs }: TakenTabs): PaneLeaf {
  const out = [...pane.tabs];
  for (const { tab, idx } of tabs) out.splice(Math.min(idx, out.length), 0, tab);
  const wasActive = was.tabs[was.activeTabIdx]?.id;
  const active = tabs.some((t) => t.tab.id === wasActive) ? wasActive : pane.tabs[pane.activeTabIdx]?.id;
  return { ...pane, tabs: out, activeTabIdx: Math.max(0, out.findIndex((t) => t.id === active)) };
}

/** `tree` with what `takeTabs` took put back where it sat. Tabs whose pane was
 *  closed since join the first one. */
export function putTabsBack(tree: PaneNode | null, taken: readonly TakenTabs[]): PaneNode | null {
  let next = tree;
  for (const part of [...taken].reverse()) {
    if (part.gone) {
      next = restorePane(next, { ...part.pane, tabs: part.tabs.map((t) => t.tab) }, part.spot);
    } else if (!next) {
      next = makePaneLeaf(part.pane.id, part.tabs.map((t) => t.tab));
    } else {
      const at = findPane(next, part.pane.id) ? part.pane.id : firstPaneId(next);
      next = mapPane(next, at, (p) => putBackIn(p, part));
    }
  }
  return next;
}
