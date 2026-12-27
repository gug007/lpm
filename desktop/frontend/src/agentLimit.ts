/** A plan's limit an agent's turn stopped at. */
export interface AgentLimit {
  /** Whose limit it is and which: "Claude hit its 5-hour limit". */
  headline: string;
  /** Millis; 0 when nothing says when it resets. */
  resetsAt: number;
}

export const LIMIT_LABEL = "Limit";
export const LIMIT_TONE = "text-[var(--accent-amber-text)]";

export function limitIsOver(limit: AgentLimit, now: number): boolean {
  return limit.resetsAt > 0 && limit.resetsAt <= now;
}
