// The project's port check (useServicePorts), for what waits on a port without
// a check of its own, and the service last seen on each port, which a service
// that has stopped no longer shows.
type Look = () => void;

const looks = new Map<string, Set<Look>>();
const owners = new Map<string, Map<number, string>>();
const latest = new Map<string, Record<string, number[]>>();

/** What a look at the project's ports found, by service. */
export function portsLookedAt(projectName: string, ports: Record<string, number[]>): void {
  const seen = owners.get(projectName) ?? new Map<number, string>();
  owners.set(projectName, seen);
  latest.set(projectName, ports);
  for (const [service, own] of Object.entries(ports)) for (const port of own) seen.set(port, service);
  for (const look of [...(looks.get(projectName) ?? [])]) look();
}

/** Calls `look` after each look at the project's ports, until the returned call. */
export function onPortsLookedAt(projectName: string, look: Look): () => void {
  const all = looks.get(projectName) ?? new Set<Look>();
  looks.set(projectName, all.add(look));
  return () => {
    all.delete(look);
    if (all.size === 0 && looks.get(projectName) === all) looks.delete(projectName);
  };
}

export function lastServiceOn(projectName: string, port: number): string | undefined {
  return owners.get(projectName)?.get(port);
}

/** The ports a service had when its project was last looked at. */
export function lastPortsOf(projectName: string, service: string): readonly number[] {
  return latest.get(projectName)?.[service] ?? [];
}
