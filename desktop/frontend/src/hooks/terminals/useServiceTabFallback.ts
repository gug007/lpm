import { useEffect } from "react";
import { ALL_SERVICES, findPane, servicesPaneId, type PaneLeaf, type PaneNode } from "../../paneTree";

/** The service a pane with no terminal tabs has to switch to because the one
 *  it remembers isn't running, or null when what it remembers still shows. */
export function serviceTabFallback(pane: PaneLeaf, running: string[]): string | null {
  if (pane.tabs.length > 0 || running.length === 0) return null;
  const active = pane.activeServiceName;
  const shows = active === ALL_SERVICES ? running.length > 1 : !!active && running.includes(active);
  return shows ? null : running[0];
}

/** Keeps a pane that holds only service tabs from going blank when a start
 *  leaves out the service it last showed. */
export function useServiceTabFallback(
  tree: PaneNode | null,
  services: { name: string }[],
  focusService: (paneId: string, serviceName: string) => void,
) {
  useEffect(() => {
    if (!tree) return;
    const pane = findPane(tree, servicesPaneId(tree));
    const name = pane && serviceTabFallback(pane, services.map((s) => s.name));
    if (pane && name) focusService(pane.id, name);
  }, [tree, services, focusService]);
}
