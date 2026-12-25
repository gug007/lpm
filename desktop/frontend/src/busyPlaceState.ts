import { plural } from "./projectArchive";
import type { BusyAgentPlace } from "./updateBusyAgents";

/** What a place's agents are doing: "working", "2 working, waiting for you". */
export function busyPlaceState(place: BusyAgentPlace): string {
  const working = place.count - place.asking;
  const parts: string[] = [];
  if (working > 0) parts.push(working === 1 ? "working" : `${working} working`);
  if (place.asking > 0) parts.push(place.asking === 1 ? "waiting for you" : `${place.asking} waiting for you`);
  return parts.join(", ");
}

/** "1 agent keeps running", "3 agents keep running". */
export function agentsKeepRunning(total: number): string {
  return `${plural(total, "agent")} ${total === 1 ? "keeps" : "keep"} running`;
}

export function busyTitle(total: number): string {
  return total === 1 ? "An agent is still working" : `${total} agents are still working`;
}

export function quitTitle(total: number): string {
  return `Quit lpm while ${total === 1 ? "an agent is" : `${total} agents are`} working?`;
}
