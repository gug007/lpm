import { useCallback, useEffect } from "react";
import { SetBrowserZoom } from "../../../bridge/commands";
import { usePageZoom, zoomSite } from "../../store/pageZoom";

export interface PageZoom {
  /** How large the site's pages are drawn, 1 for their own size. */
  level: number;
  step: (by: -1 | 0 | 1) => void;
}

/** Draws the tab's page as large as its site is kept at, and smaller by `fit`
 *  where the width picked for it needs that. */
export function useZoomedPage(
  id: string,
  { projectName, url, opened, fit }: { projectName: string; url: string; opened: boolean; fit: number | null },
): PageZoom {
  const site = zoomSite(projectName, url);
  const level = usePageZoom((s) => s.levels[site] ?? 1);
  const drawn = level * (fit ?? 1);

  useEffect(() => {
    if (opened) void SetBrowserZoom(id, drawn);
  }, [id, opened, drawn]);

  const step = useCallback(
    (by: -1 | 0 | 1) => {
      if (site) usePageZoom.getState().step(site, by);
    },
    [site],
  );

  return { level, step };
}
