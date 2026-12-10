import type { CommandMap } from "../backend";
import { changed, project, projects, type Project } from "./state";

// Each copy on its own ports, as copyports.rs does it: the original's ports
// moved up by the copy's slot times the step.

const originalOf = (p: Project): Project | undefined => (p.parentName ? project(p.parentName) : p);

function shiftOf(p: Project): { step: number; offset: number } | undefined {
  const step = originalOf(p)?.copyPorts;
  if (!step) return undefined;
  return { step, offset: p.parentName ? (p.copySlot ?? 0) * step : 0 };
}

export function portIn(p: Project, port: number | undefined): number {
  const offset = shiftOf(p)?.offset ?? 0;
  return port ? port + offset : 0;
}

// What a project's info says about its ports, beside each service's own.
export function copyPortsInfo(p: Project): { copyPorts?: number; portOffset?: number } {
  const shift = shiftOf(p);
  if (!shift) return {};
  return shift.offset ? { copyPorts: shift.step, portOffset: shift.offset } : { copyPorts: shift.step };
}

export function giveSlot(copy: Project): void {
  const taken = new Set(
    [...projects.values()].filter((p) => p.parentName === copy.parentName).map((p) => p.copySlot),
  );
  let slot = 1;
  while (taken.has(slot)) slot++;
  copy.copySlot = slot;
}

function setCopyPorts({ name, step }: Record<string, unknown>): null {
  const p = project(String(name));
  const original = p && originalOf(p);
  if (!original) throw new Error(`project "${name}" not found`);
  original.copyPorts = typeof step === "number" ? step : undefined;
  if (original.copyPorts) {
    for (const copy of projects.values()) {
      if (copy.parentName === original.name && !copy.copySlot) giveSlot(copy);
    }
  }
  changed();
  return null;
}

export const copyPortsCommands: CommandMap = {
  set_copy_ports: setCopyPorts,
};
