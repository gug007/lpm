import type { BrowserService } from "./browserServices";
import { collectPanes, followsAgentTitle, mapPane, type PaneNode } from "./paneTree";
import { portTabLabel } from "./portLinks";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "0.0.0.0", "[::1]"]);

export interface TabLabelSource {
  // The project's running services with a page to show.
  services: readonly BrowserService[];
  // The project's own port behind one on this computer, null when unknown.
  portBehind: (localPort: number) => number | null;
}

/** What a Browser tab named `current` is called while it shows `url`: the
 *  service serving it, "web :3000", or the site it's on. */
export function browserTabLabel(url: string, current: string, { services, portBehind }: TabLabelSource): string {
  let at: URL;
  try {
    at = new URL(url);
  } catch {
    return current;
  }
  if (!/^https?:$/.test(at.protocol)) return current;
  if (!LOOPBACK.has(at.hostname)) return at.host.replace(/^www\./, "");
  const port = portBehind(Number(at.port) || (at.protocol === "https:" ? 443 : 80));
  if (port === null) return current;
  const service = services.find((s) => s.port === port)?.name;
  // A service that stopped, or that isn't seen listening yet, keeps its name.
  if (!service && current.endsWith(` :${port}`)) return current;
  return portTabLabel(port, service);
}

/** `tree` with its Browser tabs named after the pages they show, or `tree`
 *  itself when they are. A name someone typed stays. */
export function nameBrowserTabs(tree: PaneNode, urls: Record<string, string>, source: TabLabelSource): PaneNode {
  let next = tree;
  for (const pane of collectPanes(tree)) {
    const tabs = pane.tabs.map((tab) => {
      const url = urls[tab.id];
      if (tab.kind !== "browser" || !url || !followsAgentTitle(tab)) return tab;
      const label = browserTabLabel(url, tab.label, source);
      return label === tab.label ? tab : { ...tab, label };
    });
    if (tabs.some((tab, i) => tab !== pane.tabs[i])) next = mapPane(next, pane.id, (p) => ({ ...p, tabs }));
  }
  return next;
}
