import { machineOf } from "./peer/markers";
import type { PeerClient } from "./peer/usePeerState";
import { visitFromSettings } from "./settingsVisit";
import { hasSitesPage } from "./sitesPage";
import { useAppStore } from "./store/app";
import type { ProjectInfo } from "./types";

interface Shown {
  selected: string | null;
  mruProjects: string[];
  projects: ProjectInfo[];
}

/** The project whose Browser & Sign-ins page Settings leads to on a machine
 *  (`slug`, or "" for this one): the last one used there that has the page. */
export function sitesProject(shown: Shown, slug: string, peers: readonly PeerClient[]): string | null {
  const has = shown.projects
    .filter((p) => machineOf(p.name) === slug && hasSitesPage(p.name, p.isRemote, peers))
    .map((p) => p.name);
  const recent = [shown.selected, ...shown.mruProjects].find((name) => name !== null && has.includes(name));
  return recent ?? has[0] ?? null;
}

export function openSitesFromSettings(project: string): void {
  visitFromSettings("projects");
  useAppStore.getState().openProjectDetailView(project, "sites");
}
