import { findParentProject, projectDisplayName } from "../../components/ProjectNameDisplay";
import { pagePort } from "../../browserServices";
import type { ProjectInfo, ServiceInfo } from "../../types";
import type { PaletteItem, PaletteTone } from "../types";
import { whereDetail, type Machines } from "./where";

export interface ServiceActs {
  show: (project: string, service: string) => void;
  start: (project: string, service: string) => void;
  restart: (project: string, service: string) => void;
  stop: (project: string, service: string) => void;
  openPage: (project: string, service: string, port: number) => void;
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
// one's output and starts a stopped one; ⌘Return restarts. A running one also
// has a Stop row, and one for its page when it serves one. The services of the project on screen show before anything
// is typed.
export function serviceItems(
  projects: ProjectInfo[],
  selected: string | null,
  acts: ServiceActs,
  machines: Machines = {},
): PaletteItem[] {
  const items: PaletteItem[] = [];
  for (const project of projects) {
    if (project.archived) continue;
    const home = whereDetail(projectDisplayName(project, findParentProject(project, projects)), project.name, machines);
    const onScreen = project.name === selected;
    for (const service of project.allServices ?? []) {
      const live = project.running ? project.services.find((s) => s.name === service.name) : undefined;
      const { status: state, tone } = serviceState(live);
      const port = (live ?? service).port;
      const status = port ? `${state} · :${port}` : state;
      items.push({
        id: `service:${project.name}:${service.name}`,
        kind: "service",
        title: service.name,
        detail: home,
        keywords: `${service.cmd} ${port ? `${port} localhost:${port}` : ""}`,
        status,
        tone,
        boost: onScreen ? 3 : 0,
        featured: onScreen,
        open: live
          ? { label: "Show", run: () => acts.show(project.name, service.name) }
          : { label: "Start", run: () => acts.start(project.name, service.name) },
        alt: live ? { label: "Restart", run: () => acts.restart(project.name, service.name) } : undefined,
      });
      if (!live) continue;
      const page = pagePort(project.name, live);
      if (page !== null) {
        items.push({
          id: `service-page:${project.name}:${service.name}`,
          kind: "service",
          title: `Open ${service.name}'s page`,
          detail: home,
          keywords: `browser ${page} localhost:${page}`,
          status: `${state} · :${page}`,
          tone,
          boost: 1,
          open: { label: "Open", run: () => acts.openPage(project.name, service.name, page) },
        });
      }
      items.push({
        id: `service-stop:${project.name}:${service.name}`,
        kind: "service",
        title: `Stop ${service.name}`,
        detail: home,
        keywords: "stop kill halt end service",
        status,
        tone,
        open: { label: "Stop", run: () => acts.stop(project.name, service.name) },
      });
    }
  }
  return items;
}
