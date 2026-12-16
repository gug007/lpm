import { MACHINE as M } from "./machineWords";

// The computer lpm runs on, as worksharing.rs names it.
export const HERE = "here";
export const WORK_SHARING_CHANGED = "work-sharing-changed";

export type SharingState = "ready" | "offline" | "notAllowed" | "needsUpdate" | "otherSystem";

// A computer that could take a project's heavy work (`lpm exec --on any`).
export interface SharingComputer {
  id: string;
  name: string;
  on: boolean;
  state: SharingState;
  platform: string;
  running: string[];
}

export function canTakeWork(c: SharingComputer): boolean {
  return c.state === "ready";
}

export function sharingOn(computers: SharingComputer[]): SharingComputer[] {
  return computers.filter((c) => canTakeWork(c) && c.on);
}

// Switching off the last one would leave the project's work nowhere to run.
export function isLastOn(c: SharingComputer, computers: SharingComputer[]): boolean {
  const on = sharingOn(computers);
  return on.length === 1 && on[0].id === c.id;
}

export function sharingLabel(computers: SharingComputer[]): string {
  const on = sharingOn(computers);
  if (on.length === 0) return "No computer on";
  return on.length === 1 ? `${on[0].name} only` : `${on.length} computers`;
}

export function sharingSummary(computers: SharingComputer[]): string {
  const on = sharingOn(computers);
  if (on.length === 0) return "No computer that's on can take work now";
  if (on.length === 1) return `All work runs on ${midSentence(on[0])}`;
  return `Work is shared evenly between ${on.length} computers`;
}

function midSentence(c: SharingComputer): string {
  return c.name === M.ThisMachine ? M.thisMachine : c.name;
}

const SYSTEMS: Record<string, string> = { macos: "macOS", linux: "Linux", windows: "Windows" };

function systemName(platform: string): string {
  return SYSTEMS[platform] ?? platform;
}

// What the user can do about a computer that can't be used.
export function sharingFix(c: SharingComputer): string | undefined {
  if (c.state === "notAllowed") return `Settings → Connections → ${c.name} → Let agents here run commands there`;
  if (c.state === "needsUpdate") return `Update lpm on ${c.name}`;
  return undefined;
}

export function sharingStatus(c: SharingComputer, computers: SharingComputer[]): string {
  if (c.running.length > 1) return `Running ${c.running.length} commands`;
  if (c.running.length === 1) return `Running ${c.running[0]}`;
  switch (c.state) {
    case "offline":
      return "Offline";
    case "notAllowed":
      return "Doesn't allow commands";
    case "needsUpdate":
      return "Needs a newer lpm";
    case "otherSystem": {
      const here = computers.find((other) => other.id === HERE);
      return `Runs ${systemName(c.platform)}, not ${systemName(here?.platform ?? "")}`;
    }
    default:
      return c.on ? "Ready" : "Not used for this project";
  }
}
