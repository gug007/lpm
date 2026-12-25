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
