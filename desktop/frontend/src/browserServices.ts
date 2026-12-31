import { lastPortsOf } from "./portLooks";
import { protocolForPort } from "./portProtocols";

export interface BrowserService {
  name: string;
  port: number;
}

export interface RunningService {
  name: string;
  ports?: number[];
  exited?: boolean;
}

/** The running services with a page to show: a database's port has none. */
export function webServices(services: readonly RunningService[]): BrowserService[] {
  return services
    .filter((s) => !s.exited)
    .flatMap((s) => (s.ports ?? []).filter((port) => !protocolForPort(port)).map((port) => ({ name: s.name, port })));
}

/** The port of a running service's page, in a project that may not be on
 *  screen: the one it's set to, or was last seen on. */
export function pagePort(projectName: string, service: RunningService & { port?: number }): number | null {
  if (service.exited) return null;
  const ports = service.port ? [service.port] : lastPortsOf(projectName, service.name);
  return ports.find((port) => !protocolForPort(port)) ?? null;
}
