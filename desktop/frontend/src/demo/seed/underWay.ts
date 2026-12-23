import { parseLaunch } from "../agents/parse";
import { MINUTE, SECOND } from "./sample/clock";
import type { SeedProject, SeedSession } from "./types";

// Each agent joined a while after the one before it.
const FIRST_STARTED = 3 * MINUTE;
const APART = 70 * SECOND;

// Every agent the project has a task for, caught halfway through it.
export function sessionsUnderWay(p: SeedProject): SeedSession[] {
  return p.actions
    .flatMap((a) => {
      const kind = a.task && parseLaunch(a.cmd)?.kind;
      return kind ? [{ kind, task: a.task! }] : [];
    })
    .map(({ kind, task }, i) => ({
      kind,
      task,
      state: "running" as const,
      ageMs: Math.max(SECOND, FIRST_STARTED - i * APART),
      shown: Math.ceil(task.steps.length / 2),
    }));
}
