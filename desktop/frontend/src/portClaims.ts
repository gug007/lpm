import type { ListeningPort } from "./components/ports/portsModel";
import { LOCAL_MACHINE } from "./components/ports/portsModel";
import { peerSlugOf } from "./peer/markers";
import type { ProjectInfo, ServiceInfo } from "./types";

// Who a port already belongs to, for one about to be written into a service.
// Ports are compared as the config writes them within the project, and as they
// are listened on (a copy may move its own) with every other project on the
// same computer.

export interface PortClaim {
  service: string;
  /** The other project's name; empty when it is this one's own service. */
  project: string;
}

export interface PortScope {
  projectName: string;
  /** The project's other services. */
  services: readonly ServiceInfo[];
  projects: readonly ProjectInfo[];
}

const written = (s: ServiceInfo) => s.configPort ?? s.port;
const familyOf = (p: ProjectInfo) => p.parentName || p.name;

function own(scope: PortScope): ProjectInfo | undefined {
  return scope.projects.find((p) => p.name === scope.projectName);
}

// Copies of one project share its ports by design, and an SSH project's are on
// its own server.
function neighbors(scope: PortScope): ProjectInfo[] {
  const me = own(scope);
  if (!me || me.isRemote) return [];
  const slug = peerSlugOf(me.name);
  return scope.projects.filter(
    (p) => p.name !== me.name && !p.isRemote && peerSlugOf(p.name) === slug && familyOf(p) !== familyOf(me),
  );
}

export function claimInProject(port: number, scope: PortScope): PortClaim | null {
  const service = scope.services.find((s) => written(s) === port);
  return service ? { service: service.name, project: "" } : null;
}

export function claimElsewhere(port: number, scope: PortScope): PortClaim | null {
  const listened = port + (own(scope)?.portOffset ?? 0);
  for (const project of neighbors(scope)) {
    const service = project.allServices.find((s) => s.port === listened);
    if (service) return { service: service.name, project: project.name };
  }
  return null;
}

/** The first port after `port` that no service or action has and that nothing
 *  listens on right now, or 0 when there is none left. */
export function nextFreePort(port: number, scope: PortScope, listening: readonly ListeningPort[] = []): number {
  const me = own(scope);
  const offset = me?.portOffset ?? 0;
  const machine = peerSlugOf(scope.projectName) ?? LOCAL_MACHINE;
  const inProject = new Set([
    ...scope.services.map(written),
    ...(me?.actions ?? []).flatMap((a) => a.port ?? []),
  ]);
  const onComputer = new Set([
    ...neighbors(scope).flatMap((p) => [
      ...p.allServices.map((s) => s.port),
      ...(p.actions ?? []).flatMap((a) => a.port ?? []),
    ]),
    ...(me?.isRemote ? [] : listening.filter((l) => l.machine === machine).map((l) => l.port)),
  ]);
  for (let next = port + 1; next + offset <= 65535; next++) {
    if (!inProject.has(next) && !onComputer.has(next + offset)) return next;
  }
  return 0;
}
