import { workingTotal } from "./busyPlaceState";
import type { LongCommand } from "./quitCommands";
import { busyTotal, type BusyAgentPlace } from "./updateBusyAgents";

// What quitting does to what it lists, above the list. An agent stopped on a
// question gets nothing done with lpm closed, so it is never said to carry on.
export function quitText(places: BusyAgentPlace[], commands: LongCommand[], canKeep: boolean): string {
  const total = busyTotal(places);
  const working = workingTotal(places);
  const waiting = total - working;
  const agentsOnly = commands.length === 0;
  const one = total + commands.length === 1;

  if (!canKeep) {
    if (!agentsOnly) return `Quitting now stops ${one ? "this" : "these"}:`;
    const stopped = working > 0 ? "" : one ? "It stopped on a question. " : "They stopped on questions. ";
    return `${stopped}Quitting now ends ${one ? "it" : "them"} mid-task:`;
  }
  if (agentsOnly && working === 0 && waiting > 0) {
    return one
      ? "It stopped on a question and does nothing more until you answer, also with lpm closed:"
      : "They stopped on questions and do nothing more until you answer, also with lpm closed:";
  }
  if (agentsOnly && waiting > 0) {
    const go = working === 1 ? "The one working can keep going" : "The ones working can keep going";
    const stay = waiting === 1 ? "The one waiting does nothing more" : "The ones waiting do nothing more";
    return `${go} with lpm closed. ${stay} until you answer:`;
  }
  const keep = `${one ? "It can keep" : "They can keep"} ${agentsOnly ? "working" : "running"} with lpm closed`;
  const tabs = one ? "its tab picks up where it is" : "their tabs pick up where they are";
  return `${keep}, and ${tabs} when you open lpm again:`;
}
