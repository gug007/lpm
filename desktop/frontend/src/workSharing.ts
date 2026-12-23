import { MACHINE as M } from "./machineWords";

// The computer lpm runs on, as worksharing.rs names it.
export const HERE = "here";
export const WORK_SHARING_CHANGED = "work-sharing-changed";

export type SharingState = "ready" | "offline" | "notAllowed" | "needsUpdate" | "otherSystem";

// A command of the project (`lpm exec`), and for how long it had run when it was read.
export interface WorkCommand {
  id: number;
  command: string;
  ranMs: number;
}

// A computer that could take a project's heavy work (`lpm exec --on any`).
export interface SharingComputer {
  id: string;
  name: string;
  on: boolean;
  state: SharingState;
  platform: string;
  running: WorkCommand[];
  // The project's agents run commands there without being asked about.
  always: boolean;
  // Something can be done from here about its `state` (unblock).
  canUse: boolean;
  wake: "" | "waking" | "failed";
}

export interface SharedWork {
  computers: SharingComputer[];
  // The commands that wait for a free computer.
  waiting: WorkCommand[];
  // Letting the others go first while the first computer is on battery; null
  // when it has none.
  sparing: { on: boolean; onBattery: boolean } | null;
  // Another number once a command finished.
  finished: number;
}

export const NO_WORK: SharedWork = { computers: [], waiting: [], sparing: null, finished: 0 };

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

// It goes last now, to spare its battery. Alone it takes the work all the same.
export function isSpared(c: SharingComputer, { computers, sparing }: SharedWork): boolean {
  if (c.id !== HERE || !sparing?.on || !sparing.onBattery) return false;
  const on = sharingOn(computers);
  return on.length > 1 && on.includes(c);
}

export function sharingLabel({ computers, waiting }: SharedWork): string {
  const on = sharingOn(computers);
  let label = `${on.length} computers`;
  if (on.length === 0) label = "No computer on";
  else if (on.length === 1) label = `${on[0].name} only`;
  return waiting.length > 0 ? `${label} · ${waiting.length} waiting` : label;
}

export function sharingSummary(work: SharedWork): string {
  const { computers, waiting } = work;
  const running = computers.reduce((sum, c) => sum + c.running.length, 0);
  const busy = [running && `${running} running`, waiting.length && `${waiting.length} waiting`].filter(Boolean);
  if (busy.length > 0) return busy.join(", ");
  const on = sharingOn(computers);
  if (on.length === 0) return "No computer that's on can take work now";
  if (on.length === 1) return `All work runs on ${midSentence(on[0].name)}`;
  const spared = computers.find((c) => isSpared(c, work));
  if (spared) return `${spared.name} is on battery, so it goes last`;
  return `Work is shared evenly between ${on.length} computers`;
}

// One that ran something may not be connected any more.
export function computerName(id: string, computers: SharingComputer[]): string {
  return computers.find((c) => c.id === id)?.name ?? M.AnotherMachine;
}

// A command whose output is open, and the computer it was on then.
export interface ShownRun {
  id: number;
  command: string;
  on: string;
}

// A computer's name, as said inside a sentence.
export function midSentence(name: string): string {
  return name === M.ThisMachine ? M.thisMachine : name;
}

const SYSTEMS: Record<string, string> = { macos: "macOS", linux: "Linux", windows: "Windows" };

function systemName(platform: string): string {
  return SYSTEMS[platform] ?? platform;
}

// The button that makes a computer usable, and what it does in full.
export function unblock(c: SharingComputer): { label: string; title: string } | null {
  if (!c.canUse) return null;
  switch (c.state) {
    case "notAllowed":
      return { label: "Allow", title: `Let agents here run commands on ${c.name}` };
    case "offline":
      return { label: "Wake", title: `Wake ${c.name} if it's asleep` };
    case "otherSystem":
      return { label: "Use anyway", title: `Use it when the project's commands run on ${systemName(c.platform)} too` };
    default:
      return null;
  }
}

// Why a computer can't take work now.
export function unusableStatus(c: SharingComputer): string {
  switch (c.state) {
    case "offline":
      if (c.wake === "waking") return "Waking it…";
      return c.wake === "failed" ? "Didn't wake" : "Offline";
    case "notAllowed":
      return "No commands yet";
    case "needsUpdate":
      return "Needs a newer lpm";
    default:
      return systemName(c.platform);
  }
}

// What a computer that can take work does now, when it runs nothing.
export function idleStatus(c: SharingComputer, work: SharedWork): string {
  if (!c.on) return "Not used for this project";
  if (isSpared(c, work)) return "On battery, used last";
  return c.always ? "Ready, always allowed" : "Ready";
}
