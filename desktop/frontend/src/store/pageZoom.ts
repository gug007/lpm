import { create } from "zustand";
import { readLocalJson, writeLocalJson } from "../localJson";
import { ownPageUrl } from "../peer/projectPorts";

// How large each site's pages are drawn in the browser tabs, by site; one not
// here is at its own size. Kept on this computer.
const KEY = "lpm:pageZoom";
const LEVELS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.75, 2, 2.5, 3];
const LIMIT = 200;

interface PageZoomState {
  levels: Record<string, number>;
  /** One step larger or smaller, or back to its own size for 0. */
  step: (site: string, by: -1 | 0 | 1) => void;
}

function load(): Record<string, number> {
  return readLocalJson(
    KEY,
    (saved) =>
      saved && typeof saved === "object"
        ? Object.fromEntries(Object.entries(saved).filter(([, level]) => LEVELS.includes(level as number)))
        : undefined,
    {},
  );
}

export function steppedZoom(level: number, by: -1 | 0 | 1): number {
  if (by === 0) return 1;
  return LEVELS[Math.min(Math.max(LEVELS.indexOf(level) + by, 0), LEVELS.length - 1)];
}

export const usePageZoom = create<PageZoomState>((set, get) => ({
  levels: load(),
  step: (site, by) => {
    const { [site]: level = 1, ...rest } = get().levels;
    const next = steppedZoom(level, by);
    if (next === level) return;
    const kept = Object.entries(rest).slice(1 - LIMIT);
    const levels = next === 1 ? rest : { ...Object.fromEntries(kept), [site]: next };
    set({ levels });
    writeLocalJson(KEY, levels);
  },
}));

/** The site a page's zoom is kept for, such as "localhost:3000". */
export function zoomSite(projectName: string, url: string): string {
  try {
    return new URL(ownPageUrl(projectName, url)).host;
  } catch {
    return "";
  }
}
