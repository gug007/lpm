import { shortDuration } from "./jobsFormat";
import { plural } from "./projectArchive";
import type { AskingAgent } from "./quitAsking";
import type { LongCommand } from "./quitCommands";
import { busyTotal, type BusyAgentPlace } from "./updateBusyAgents";

/** What a place's agents are doing: "working", "2 working, waiting for you". */
export function busyPlaceState(place: BusyAgentPlace): string {
  const working = place.count - place.asking;
  const parts: string[] = [];
  if (working > 0) parts.push(working === 1 ? "working" : `${working} working`);
  if (place.asking > 0) parts.push(place.asking === 1 ? "waiting for you" : `${place.asking} waiting for you`);
  return parts.join(", ");
}

/** The same, with how long its one agent has waited: "waiting for 4m". */
export function quitPlaceState(place: BusyAgentPlace, question: AskingAgent | undefined, now: number): string {
  if (place.count !== 1 || !question) return busyPlaceState(place);
  return `waiting for ${shortDuration(now - question.since)}`;
}

/** "1 agent keeps running", "3 agents keep running". */
export function agentsKeepRunning(total: number): string {
  return `${plural(total, "agent")} ${total === 1 ? "keeps" : "keep"} running`;
}

/** How many agents are at work rather than stopped on a question. */
export function workingTotal(places: BusyAgentPlace[]): number {
  return places.reduce((sum, place) => sum + place.count - place.asking, 0);
}

export function busyTitle(total: number): string {
  return total === 1 ? "An agent is still working" : `${total} agents are still working`;
}

/** A place's agents in a list they share with commands, so each says it is one:
 *  "Codex, waiting for you", "2 agents working, 1 waiting for you". */
export function busyAgentsText(place: BusyAgentPlace): string {
  if (place.count === 1) return `${place.agent ?? "1 agent"}, ${busyPlaceState(place)}`;
  const working = place.count - place.asking;
  if (working === 0) return `${place.count} agents waiting for you`;
  const asking = place.asking > 0 ? `, ${place.asking} waiting for you` : "";
  return `${plural(working, "agent")} working${asking}`;
}

/** Agents stopped on a question aren't working, so the title counts the others,
 *  or says who waits when there are none. */
export function quitTitle(places: BusyAgentPlace[], commands: LongCommand[]): string {
  const total = busyTotal(places);
  if (commands.length === 0) {
    const working = workingTotal(places);
    if (total > 0 && working === 0) {
      return `Quit lpm while ${total === 1 ? `${places[0].agent ?? "an agent"} waits` : `${total} agents wait`} for you?`;
    }
    return `Quit lpm while ${working === 1 ? "an agent is" : `${working} agents are`} working?`;
  }
  if (total > 0) return "Quit lpm while work is running?";
  return `Quit lpm while ${commands.length === 1 ? "a command is" : `${commands.length} commands are`} running?`;
}
