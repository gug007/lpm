import { LocalServerDown } from "../bridge/commands";
import { loopbackPort } from "./loopback";
import { peerSlugOf } from "./peer/markers";
import { projectPortBehind } from "./peer/projectPorts";
import { lastServiceOn } from "./portLooks";
import { useAppStore } from "./store/app";
import type { ProjectInfo } from "./types";

type Services = Pick<ProjectInfo, "running" | "services">;

const projectPort = (projectName: string, port: number) => projectPortBehind(projectName, port) ?? port;

/** Whether nothing answers at an address of this computer. `url` is where this
 *  computer reaches the project's server: the tunnel's, for a connected one. */
export function serverDown(projectName: string, url: string): Promise<boolean> {
  if (loopbackPort(url) === null) return Promise.resolve(false);
  return LocalServerDown(url, peerSlugOf(projectName) !== null).catch(() => false);
}

/** The server as the project knows it, such as "localhost:3000". */
export function serverName(projectName: string, url: string): string {
  const { hostname, port, host } = new URL(url);
  return port ? `${hostname}:${projectPort(projectName, Number(port))}` : host;
}

/** The project's service an address belongs to, running or not. */
export function serviceAt(project: ProjectInfo | undefined, url: string): string | null {
  const local = loopbackPort(url);
  if (!project || local === null) return null;
  const port = projectPort(project.name, local);
  const services = project.allServices ?? [];
  const seen = lastServiceOn(project.name, port);
  return services.find((s) => s.port === port)?.name ?? services.find((s) => s.name === seen)?.name ?? null;
}

/** Whether a service runs, or is about to again after a crash. */
export function serviceUp(project: Services | undefined, name: string): boolean {
  return !!project?.running && (project.services ?? []).some((s) => s.name === name && (!s.exited || !!s.restarting));
}

/** The service of a project an address belongs to, and whether it's up. */
export function serviceOf(projectName: string, url: string): { name: string; up: boolean } | null {
  const project = useAppStore.getState().projects.find((p) => p.name === projectName);
  const name = serviceAt(project, url);
  return name === null ? null : { name, up: serviceUp(project, name) };
}
