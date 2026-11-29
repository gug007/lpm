import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import type { RunAfterWait } from "../../runAfter/types";

// The demo keeps the waits as run_after.rs does: one per action, in memory.
let waits: RunAfterWait[] = [];

function same(w: RunAfterWait, project: unknown, action: unknown): boolean {
  return w.project === project && w.action === action;
}

function changed() {
  emitEvent("run-after-changed", structuredClone(waits));
}

export const runAfterCommands: CommandMap = {
  run_after_list: () => structuredClone(waits),
  run_after_arm: ({ wait }) => {
    const next = { ...(wait as RunAfterWait) };
    if (!next.armedAt) next.armedAt = Date.now();
    waits = [...waits.filter((w) => !same(w, next.project, next.action)), next];
    changed();
    return null;
  },
  run_after_update: ({ project, action, now, state }) => {
    const found = waits.find((w) => same(w, project, action));
    if (!found) return null;
    waits = waits.map((w) =>
      w === found ? { ...w, now: String(now ?? ""), state: (state as RunAfterWait["state"]) ?? null } : w,
    );
    changed();
    return null;
  },
  run_after_take: ({ project, action }) => {
    const found = waits.find((w) => same(w, project, action));
    if (!found) return null;
    waits = waits.filter((w) => w !== found);
    changed();
    return found;
  },
  background_action_runs: () => [],
};
