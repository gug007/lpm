import { listPhrase } from "./cronDescribe";
import { parsePeerMarker, prefixName } from "./peer/markers";
import { liveServices } from "./serviceExit";
import type { ProjectInfo } from "./types";

/** The project a taken port belongs to, on the computer the start is on. */
export function holderProject(
  conflict: { lpmProject: string },
  startingProject: string,
  projects: readonly ProjectInfo[],
): ProjectInfo | undefined {
  if (!conflict.lpmProject) return undefined;
  const slug = parsePeerMarker(startingProject)?.slug;
  const name = slug ? prefixName(slug, conflict.lpmProject) : conflict.lpmProject;
  return projects.find((p) => p.name === name);
}

/** Freeing a port a project holds stops the project, not just the one service
 *  on it: "Stopping it stops all of shop: web and api." */
export function stopsLine(label: string, holder: ProjectInfo | undefined): string {
  const running = holder ? liveServices(holder).map((s) => s.name) : [];
  return `Stopping it stops all of ${label}${running.length > 0 ? `: ${listPhrase(running)}` : ""}.`;
}
