import { useEffect, useMemo, type RefObject } from "react";
import { webServices, type RunningService } from "../../browserServices";
import { nameBrowserTabs } from "../../browserTabLabel";
import { IS_MIRROR_WINDOW } from "../../mirror";
import type { PaneNode } from "../../paneTree";
import { projectPortBehind } from "../../peer/projectPorts";
import { useBrowserUrls } from "../../store/browserUrls";

interface BrowserTabNamesOptions {
  projectName: string;
  services: readonly RunningService[];
  treeRef: RefObject<PaneNode | null>;
  applyTree: (next: PaneNode | null) => void;
}

/** Keeps the project's Browser tabs named after the pages they show. */
export function useBrowserTabNames({ projectName, services, treeRef, applyTree }: BrowserTabNamesOptions): void {
  const found = webServices(services);
  // The services come anew with every line they print.
  const key = JSON.stringify(found);
  const web = useMemo(() => found, [key]);

  useEffect(() => {
    if (IS_MIRROR_WINDOW) return;
    const source = { services: web, portBehind: (port: number) => projectPortBehind(projectName, port) };
    const rename = () => {
      const tree = treeRef.current;
      if (!tree) return;
      const named = nameBrowserTabs(tree, useBrowserUrls.getState().urls, source);
      if (named !== tree) applyTree(named);
    };
    rename();
    return useBrowserUrls.subscribe((s, prev) => s.urls !== prev.urls && rename());
  }, [projectName, web, treeRef, applyTree]);
}
