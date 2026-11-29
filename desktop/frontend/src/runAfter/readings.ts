import { agentStateOf } from "../agentStatus";
import type { ProjectInfo } from "../types";
import type { ActionRun } from "./options";

export type Reading = { outcome: "wait"; now: string } | { outcome: "pass" } | { outcome: "fail"; reason: string };

/** How a wait for the agent in `terminalId` to finish stands. `tabOpen` is null
 *  when this window can't tell (it never opened the project). */
export function readAgent(
  project: Pick<ProjectInfo, "statusEntries" | "seenEntries"> | undefined,
  terminalId: string,
  tabOpen: boolean | null,
): Reading {
  const states = [...(project?.statusEntries ?? []), ...(project?.seenEntries ?? [])]
    .filter((entry) => entry.paneID === terminalId)
    .map((entry) => agentStateOf(entry.value));
  if (states.includes("working")) return { outcome: "wait", now: "working" };
  if (states.includes("needs-you")) return { outcome: "wait", now: "needs you" };
  if (states.includes("error")) return { outcome: "fail", reason: "The agent stopped on a problem." };
  if (states.includes("done")) return { outcome: "pass" };
  if (tabOpen === false) return { outcome: "fail", reason: "Its tab was closed." };
  if (!project) return { outcome: "wait", now: "" };
  return { outcome: "pass" };
}

/** How a wait for a background run to end stands. */
export function readAction(run: ActionRun | undefined, name: string): Reading {
  if (!run) return { outcome: "fail", reason: `lpm lost track of ${name}.` };
  if (run.running) return { outcome: "wait", now: "running" };
  if (run.success) return { outcome: "pass" };
  if (run.error === "cancelled") return { outcome: "fail", reason: `${name} was stopped.` };
  return { outcome: "fail", reason: run.error ? `${name} failed: ${run.error}` : `${name} failed.` };
}
