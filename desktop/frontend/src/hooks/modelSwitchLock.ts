import { create } from "zustand";
import type { SwitchableCLI } from "../agentModelSwitch";
import { toast } from "../notifications/toast";

// Terminals with a switch in flight, and the narrower set whose agent currently
// has a picker open under lpm's control. Neither is component state: a switch
// must finish (or back itself out) even if the composer unmounts under it — the
// composer is keyed by terminal, so merely clicking another tab would otherwise
// abandon Codex's picker open.
const useSwitches = create<{ busy: Record<string, true> }>(() => ({ busy: {} }));
const driving = new Set<string>();

/** True while a switch is in flight in this terminal, wherever it was started. */
export function useModelSwitching(terminalId: string): boolean {
  return useSwitches((s) => !!s.busy[terminalId]);
}

/** True while lpm has this terminal's agent in a picker, so a prompt sent now
 *  would land there instead of reaching the agent. Only Codex is ever driven
 *  this way; Claude's switch is plain commands and blocks nothing. */
export function isSwitchingModel(terminalId: string): boolean {
  return driving.has(terminalId);
}

/** True, having said so, while a switch has the agent's picker open: a prompt
 *  is kept back for another try. */
export function heldBySwitch(terminalId: string): boolean {
  if (!isSwitchingModel(terminalId)) return false;
  toast.error("Switching model — try again in a moment.");
  return true;
}

/** Runs a switch with the terminal locked, so two can't interleave. Null when
 *  one is already in flight. */
export async function whileSwitching<T>(terminalId: string, cli: SwitchableCLI, run: () => Promise<T>): Promise<T | null> {
  if (useSwitches.getState().busy[terminalId]) return null;
  useSwitches.setState((s) => ({ busy: { ...s.busy, [terminalId]: true } }));
  if (cli === "codex") driving.add(terminalId);
  try {
    return await run();
  } finally {
    driving.delete(terminalId);
    useSwitches.setState(({ busy: { [terminalId]: _done, ...busy } }) => ({ busy }));
  }
}
