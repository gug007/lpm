import type { ProjectInfo } from "./types";

// Each copy on its own ports, as src-tauri/src/copyports.rs moves them: the
// original's ports up by the copy's slot times the step.

export const COPY_PORT_STEP = 100;

export interface PortedService {
  name: string;
  port: number;
  // Its command names the port itself, so it starts there whatever $PORT says.
  fixed: boolean;
}

// The original's services that listen on a port, as its config writes them.
export function portedServices(original: ProjectInfo): PortedService[] {
  return (original.allServices ?? [])
    .map((s) => {
      const port = s.configPort ?? s.port;
      return { name: s.name, port, fixed: namesPort(s.configCmd ?? s.cmd, port) };
    })
    .filter((s) => s.port > 0);
}

// Why a `fixed` service can't move, with its name where nothing else shows it.
export function fixedHint(port: number, name?: string): string {
  return `${name ? `${name}'s` : "Its"} command says ${port}, so every copy would start it there. Write $PORT in its command instead.`;
}

// `${PORT:-3000}` falls back to 3000 only when PORT is unset, and lpm sets
// PORT and LPM_PORT_* whenever the switch is on.
function namesPort(cmd: string, port: number): boolean {
  const bare = cmd.replace(/\$\{(PORT|LPM_PORT_\w+):?-[^}]*\}/g, "");
  return new RegExp(`(^|[^0-9$])${port}([^0-9]|$)`).test(bare);
}

// The slots the next `count` copies take: the lowest ones no copy holds.
export function nextSlots(copies: readonly ProjectInfo[], step: number, count: number): number[] {
  const taken = new Set(copies.map((c) => (c.portOffset ?? 0) / step).filter((s) => s > 0));
  const slots: number[] = [];
  for (let slot = 1; slots.length < count; slot++) if (!taken.has(slot)) slots.push(slot);
  return slots;
}

// "3100 · 3200 · 3300…": where a port lands in the copies about to be made.
export function portPlan(port: number, slots: readonly number[], step: number, shown = 3): string {
  const ports = slots.slice(0, shown).map((slot) => port + slot * step);
  return ports.join(" · ") + (slots.length > shown ? "…" : "");
}
