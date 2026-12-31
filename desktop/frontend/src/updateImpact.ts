import { agentsKeepRunning } from "./busyPlaceState";
import { plural } from "./projectArchive";
import { actionName } from "./runAfter/options";
import type { ProjectInfo } from "./types";

/** Where the restart an update ends in would stop work (updateimpact.rs). */
export interface RestartStop {
  project: string;
  name: string;
  /** Agents mid-turn in terminals lpm runs itself. */
  agents: number;
  /** Other programs in such terminals: an editor, ssh, a test run. */
  terminals: number;
}

/** A background action running, which ends with lpm. */
export interface RestartWait {
  project: string;
  name: string;
  /** The action's name, swapped for its label once read. */
  action: string;
}

export interface UpdateImpact {
  /** Agents mid-turn in terminals the host runs: they carry on. */
  keeps: number;
  stops: RestartStop[];
  waits: RestartWait[];
  /** New terminals start in the host, so what stops is in older ones. */
  hosting: boolean;
}

export const NO_IMPACT: UpdateImpact = { keeps: 0, stops: [], waits: [], hosting: true };

/** `calm`: nothing running; `safe`: only work that carries on through it. */
export type UpdateVerdict = "calm" | "safe" | "waits" | "stops";

export function normalizeImpact(raw: unknown): UpdateImpact {
  const value = (raw ?? {}) as Partial<UpdateImpact>;
  return {
    keeps: typeof value.keeps === "number" ? value.keeps : 0,
    stops: Array.isArray(value.stops) ? value.stops : [],
    waits: Array.isArray(value.waits) ? value.waits : [],
    hosting: value.hosting !== false,
  };
}

/** Each action by the name its button shows, where the project has it. */
export function withActionLabels(impact: UpdateImpact, projects: ProjectInfo[]): UpdateImpact {
  if (impact.waits.length === 0) return impact;
  const waits = impact.waits.map((wait) => {
    const actions = projects.find((project) => project.name === wait.project)?.actions;
    return actions ? { ...wait, action: actionName(actions, wait.action) } : wait;
  });
  return { ...impact, waits };
}

export function updateVerdict(impact: UpdateImpact): UpdateVerdict {
  if (impact.stops.length > 0) return "stops";
  if (impact.waits.length > 0) return "waits";
  return impact.keeps > 0 ? "safe" : "calm";
}

/** Whether "Update when done" has anything to wait for: agents finish their
 *  turns and actions end, but an editor or ssh session never does. */
export function canWaitFor(impact: UpdateImpact): boolean {
  return impact.waits.length > 0 || impact.stops.some((stop) => stop.agents > 0);
}

function sum(stops: RestartStop[], key: "agents" | "terminals"): number {
  return stops.reduce((total, stop) => total + stop[key], 0);
}

function work(agents: number, terminals: number, joiner: string): string {
  const parts = [agents && plural(agents, "agent"), terminals && plural(terminals, "terminal")];
  return parts.filter(Boolean).join(joiner);
}

/** "1 agent", "2 terminals", "1 agent and 1 terminal". */
export function stoppedWork(stops: RestartStop[]): string {
  return work(sum(stops, "agents"), sum(stops, "terminals"), " and ");
}

/** One project's: "1 agent, 1 terminal". */
export function stopDetail(stop: RestartStop): string {
  return work(stop.agents, stop.terminals, ", ");
}

function where(places: { name: string }[]): string {
  const names = [...new Set(places.map((place) => place.name))];
  return names.length === 1 ? names[0] : `${names.length} projects`;
}

/** "Run Tests", "2 actions". */
export function waitedActions(waits: RestartWait[]): string {
  return waits.length === 1 ? waits[0].action : plural(waits.length, "action");
}

/** The line under the update offer; empty when nothing is running. */
export function verdictLine(impact: UpdateImpact): string {
  switch (updateVerdict(impact)) {
    case "stops":
      return `${stoppedWork(impact.stops)} would stop · ${where(impact.stops)}`;
    case "waits":
      return `Waits for ${waitedActions(impact.waits)} · then installs`;
    case "safe":
      return `Safe now · ${agentsKeepRunning(impact.keeps)}`;
    case "calm":
      return "";
  }
}

/** What the update offer's button says for each verdict. */
export function verdictAction(verdict: UpdateVerdict): string {
  if (verdict === "stops") return "Review";
  if (verdict === "waits") return "Update after";
  return "Update";
}

/** The Review dialog's title. `on` is " on Studio" for another computer. */
export function reviewTitle(impact: UpdateImpact, on = ""): string {
  if (impact.stops.length > 0) return `Updating now stops ${stoppedWork(impact.stops)}${on}`;
  return `${waitedActions(impact.waits)} ${impact.waits.length === 1 ? "is" : "are"} still running`;
}

/** "3 agents keep running through the restart, and so do services." */
export function keptLine(impact: UpdateImpact): string {
  if (impact.keeps === 0) return "Services keep running through the restart.";
  return `${agentsKeepRunning(impact.keeps)} through the restart, and so do services.`;
}

/** Settings' "When done" hint. */
export function waitHint(impact: UpdateImpact): string {
  const waited = [
    ...impact.stops
      .filter((stop) => stop.agents > 0)
      .map((stop) => `${plural(stop.agents, "agent")} in ${stop.name}`),
    ...impact.waits.map((wait) => wait.action),
  ];
  if (waited.length > 0) return `Waits for ${waited.join(", ")}`;
  if (impact.keeps > 0) return "Agents keep running through it, so it starts now";
  return "Nothing to wait for, so it starts now";
}

/** Settings' "Update now" hint. */
export function nowHint(impact: UpdateImpact): string {
  switch (updateVerdict(impact)) {
    case "stops":
      return `Stops ${stoppedWork(impact.stops)} in ${where(impact.stops)}`;
    case "waits":
      return `Stops ${waitedActions(impact.waits)}`;
    case "safe":
      return `Restarts lpm; ${agentsKeepRunning(impact.keeps)}`;
    case "calm":
      return "Restarts lpm right away";
  }
}
