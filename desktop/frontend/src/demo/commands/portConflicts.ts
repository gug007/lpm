import type { CommandMap } from "../backend";
import { portIn } from "./copyPorts";
import { serviceCommands, withDeps } from "./services";
import { project, projects, type Project } from "./state";

// Two running projects on one port clash, as ports.rs check_services finds:
// mostly a copy started while the original holds the same ports.

interface Conflict {
  service: string;
  port: number;
  pid: number;
  process: string;
  lpmProject: string;
  description: string;
}

function holderOf(port: number, except?: Project): { holder: Project; service: string } | undefined {
  for (const other of projects.values()) {
    if (other === except || other.remote) continue;
    const svc = other.services.find((s) => other.running.has(s.name) && portIn(other, s.port) === port);
    if (svc) return { holder: other, service: svc.name };
  }
  return undefined;
}

function conflictsOf(name: unknown, only?: string[]): Conflict[] {
  const p = project(String(name));
  if (!p) return [];
  const out: Conflict[] = [];
  for (const svc of p.services) {
    const port = portIn(p, svc.port);
    if (!port || (only && !only.includes(svc.name)) || p.running.has(svc.name)) continue;
    const held = holderOf(port, p);
    if (!held) continue;
    out.push({
      service: svc.name,
      port,
      pid: 4100 + (port % 97),
      process: "node",
      lpmProject: held.holder.name,
      description: `${held.holder.label || held.holder.name} › ${held.service}`,
    });
  }
  return out;
}

function profileServices(name: unknown, profile: unknown): string[] | undefined {
  const named = project(String(name))?.profiles.find((pr) => pr.name === (String(profile ?? "") || "default"));
  return named?.services;
}

export const portConflictCommands: CommandMap = {
  check_port_conflicts: ({ name, profile }) => conflictsOf(name, profileServices(name, profile)),
  check_port_conflicts_for_services: ({ name, services }) => {
    const p = project(String(name));
    return p ? conflictsOf(name, withDeps(p, services as string[])) : [];
  },
  resolve_port_conflict: ({ c }) => {
    const held = holderOf((c as Conflict).port);
    if (held) serviceCommands.stop_project({ name: held.holder.name });
    return null;
  },
};
