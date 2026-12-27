import { LIMIT_LABEL, limitIsOver, type AgentLimit } from "./agentLimit";
import { resetDurationShort } from "./components/stats/limitsFormat";
import { whenWords } from "./sendLater/limitContinue";

/** A limit in a word: how long until it resets, then that the agent can go on. */
export function limitWords(limit: AgentLimit, now: number): string {
  if (limitIsOver(limit, now)) return "Can go on";
  const left = resetDurationShort(limit.resetsAt / 1000, now);
  return left ? `${LIMIT_LABEL} · ${left}` : LIMIT_LABEL;
}

/** A limit in full, for a tooltip: whose it is, and when it resets. */
export function limitNote(limit: AgentLimit, now: number): string {
  if (limitIsOver(limit, now)) return `${limit.headline}\nIt has reset, so the agent can go on`;
  return limit.resetsAt ? `${limit.headline}\nResets ${whenWords(limit.resetsAt, now)}` : limit.headline;
}
