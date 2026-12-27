import { TerminalsSurviveQuit } from "../bridge/commands";
import { countBusy, statusProvider } from "./agentStatus";
import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import { isPeerName } from "./peer/markers";
import { projectAgentRows } from "./sidebarAgents";
import { GLOBAL_TERMINALS_KEY } from "./terminals";
import type { ProjectInfo, StatusEntry } from "./types";

export interface BusyAgentPlace {
  key: string;
  name: string;
  count: number;
  /** How many of `count` are stopped on a question rather than working. */
  asking: number;
  /** "Codex", when `count` is that one agent and lpm knows it by name. */
  agent?: string;
}

function busyCounts(entries: StatusEntry[] | undefined, now: number) {
  const rows = projectAgentRows({ statusEntries: entries ?? [] }, now);
  const counts = countBusy(rows.map((row) => row.state));
  const only = counts.count === 1 ? rows.find((row) => countBusy([row.state]).count === 1) : undefined;
  return only && statusProvider(only.key) !== "unknown" ? { ...counts, agent: only.provider } : counts;
}

/** Whether every open terminal outlives a quit or restart, so no agent's work
 *  ends with lpm. False when that can't be asked. */
export function terminalsSurviveQuit(): Promise<boolean> {
  return TerminalsSurviveQuit().then(
    (survive: unknown) => survive === true,
    () => false,
  );
}

export function busyTotal(places: BusyAgentPlace[]): number {
  return places.reduce((sum, place) => sum + place.count, 0);
}

/** Where agents are mid-task — working, or stopped on a question — which the
 *  restart an update ends in would cut off. A paired machine's agents run there
 *  and carry on, so they don't count. */
export function busyAgentPlaces(
  projects: ProjectInfo[],
  terminalEntries: StatusEntry[],
  now = Date.now(),
): BusyAgentPlace[] {
  const places: BusyAgentPlace[] = [];
  const terminals = busyCounts(terminalEntries, now);
  if (terminals.count > 0) places.push({ key: GLOBAL_TERMINALS_KEY, name: "Terminals", ...terminals });
  for (const project of projects) {
    if (isPeerName(project.name)) continue;
    const counts = busyCounts(project.statusEntries, now);
    if (counts.count > 0) {
      places.push({
        key: project.name,
        name: displayNameForProjectName(project.name, projects),
        ...counts,
      });
    }
  }
  return places;
}
