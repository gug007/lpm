import { findParentProject, projectDisplayName } from "../../components/ProjectNameDisplay";
import type { ProjectInfo, ServiceInfo } from "../../types";
import type { PaletteItem, PaletteTone } from "../types";

export interface ServiceActs {
  show: (project: string, service: string) => void;
  start: (project: string, service: string) => void;
  restart: (project: string, service: string) => void;
}

function serviceState(live: ServiceInfo | undefined): { status: string; tone: PaletteTone } {
  if (!live) return { status: "stopped", tone: "muted" };
  if (live.exited) {
    if (live.restarting) return { status: "starting again", tone: "amber" };
    const code = live.exitCode == null ? "" : ` ${live.exitCode}`;
    return { status: `exited${code}`, tone: "red" };
  }
  if (live.readiness === "notReady") return { status: "not ready", tone: "red" };
  if (live.readiness) return { status: live.readiness === "waiting" ? "waiting" : "starting", tone: "amber" };
  return { status: "running", tone: "green" };
}

// Every service of every project, running or not. Return shows a running
// one's output and starts a stopped one; ⌘Return restarts. The services of the
// project on screen show before anything is typed.
export function serviceItems(projects: ProjectInfo[], selected: string | null, acts: ServiceActs): PaletteItem[] {
  const items: PaletteItem[] = [];
  for (const project of projects) {
    if (project.archived) continue;
    const home = projectDisplayName(project, findParentProject(project, projects));
    const onScreen = project.name === selected;
    for (const service of project.allServices ?? []) {
      const live = project.running ? project.services.find((s) => s.name === service.name) : undefined;
      const { status, tone } = serviceState(live);
      const port = (live ?? service).port;
      items.push({
        id: `service:${project.name}:${service.name}`,
        kind: "service",
        title: service.name,
        detail: home,
        keywords: `${service.cmd} ${port ? `${port} localhost:${port}` : ""}`,
        status: port ? `${status} · :${port}` : status,
        tone,
        boost: onScreen ? 3 : 0,
        featured: onScreen,
        open: live
          ? { label: "Show", run: () => acts.show(project.name, service.name) }
          : { label: "Start", run: () => acts.start(project.name, service.name) },
        alt: live ? { label: "Restart", run: () => acts.restart(project.name, service.name) } : undefined,
      });
    }
  }
  return items;
}
