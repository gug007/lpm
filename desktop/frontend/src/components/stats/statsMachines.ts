import { MACHINE } from "../../machineWords";
import { peerNoun } from "../../peer/platform";
import type { UsageMachine } from "../../types";

export const ALL_MACHINES = "all";
export const LOCAL_MACHINE = "local";

export function machineLabel(machine: UsageMachine): string {
  return machine.local ? MACHINE.ThisMachineTitle : machine.name;
}

export function machineNames(machines: UsageMachine[]): Record<string, string> {
  return Object.fromEntries(machines.map((m) => [m.id, machineLabel(m)]));
}

// "Mac" when every computer listed is one, "computer" otherwise.
export function machinesNoun(machines: UsageMachine[]): { one: string; many: string } {
  return machines.every((m) => peerNoun(m) === "Mac")
    ? { one: "Mac", many: "Macs" }
    : { one: "computer", many: "computers" };
}

// Whether a computer's numbers are in the "All" total.
export function isCounted(machine: UsageMachine): boolean {
  return machine.connected && !machine.error;
}

/** "3 Macs", or "2 of your 3 Macs" while one can't be counted. */
export function countedMachines(machines: UsageMachine[]): string {
  const { many } = machinesNoun(machines);
  const counted = machines.filter(isCounted).length;
  return counted === machines.length
    ? `${counted} ${many}`
    : `${counted} of your ${machines.length} ${many}`;
}

export function statsSubtitle(scope: string, machines: UsageMachine[]): string {
  const picked = machines.find((m) => m.id === scope);
  if (machines.length < 2 || scope === LOCAL_MACHINE) {
    return "Local token usage across your lpm projects";
  }
  if (picked) return `Token usage on ${picked.name}`;
  const all = machines.every(isCounted);
  return `Token usage across ${all ? "your " : ""}${countedMachines(machines)}`;
}

export function machineStatus(machine: UsageMachine): string {
  if (machine.local) return machine.name;
  if (!machine.connected) return "Offline";
  if (machine.error) return "Couldn't read its stats";
  return "Online";
}
