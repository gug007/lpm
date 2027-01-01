import type { PaneLeaf } from "./paneTree";

/** What lpm's Find and zoom shortcuts do in a browser tab. A mini app's takes Find alone. */
export type BrowserKey = "find" | "zoomIn" | "zoomOut" | "zoomReset";

type Press = (key: BrowserKey) => void;

const tabs = new Map<string, Press>();

/** Has the browser or mini app tab `id` take its shortcuts, until what's returned is called. */
export function onBrowserKeys(id: string, press: Press): () => void {
  tabs.set(id, press);
  return () => {
    if (tabs.get(id) === press) tabs.delete(id);
  };
}

/** Gives a shortcut to the browser or mini app tab in front in `pane`, if there
 *  is one that takes it. */
export function pressInBrowser(pane: PaneLeaf | null | undefined, key: BrowserKey): boolean {
  if (!pane || pane.activeServiceName) return false;
  const tab = pane.tabs[pane.activeTabIdx];
  const takes = tab?.kind === "browser" || (tab?.kind === "app" && key === "find");
  const press = takes ? tabs.get(tab.id) : undefined;
  press?.(key);
  return press !== undefined;
}
