import { limitIsOver } from "../../agentLimit";
import { limitWords } from "../../agentLimitNote";
import { PAUSED_LABEL, shellsLabel } from "../../agentPause";
import { AGENT_STATE_LABEL, type AgentState } from "../../agentStatus";
import { shortDuration } from "../../jobsFormat";
import type { SidebarAgentRow } from "../../sidebarAgents";
import type { PaletteItem, PaletteTone } from "../types";

const TONE: Record<AgentState, PaletteTone | undefined> = {
  "needs-you": "amber",
  error: "red",
  working: "green",
  done: "blue",
  idle: undefined,
};

const URGENCY: Record<AgentState, number> = { "needs-you": 8, error: 6, working: 4, done: 2, idle: 0 };

const HOUR = 3_600_000;

// Under 1, so it only orders the agents that wait: the longest first, and one
// whose wait isn't known after them.
const waited = (since: number | null, now: number) => {
  const ms = since === null ? 0 : Math.max(0, now - since);
  return ms / (ms + HOUR);
};

function stateWords(row: SidebarAgentRow, now: number): Pick<PaletteItem, "status" | "tone"> {
  if (row.pause) return { status: `${PAUSED_LABEL} · ${shellsLabel(row.pause)}`, tone: "violet" };
  if (row.limit && row.state === "error") {
    return { status: limitWords(row.limit, now), tone: limitIsOver(row.limit, now) ? "green" : "amber" };
  }
  const timed = row.since !== null && row.until === undefined && row.state !== "idle";
  const word = AGENT_STATE_LABEL[row.state];
  return {
    status: timed ? `${word} · ${shortDuration(now - (row.since as number))}` : word,
    tone: TONE[row.state],
  };
}

/** What a tab's row says of its agent, in the sidebar's words and with its
 *  time as it was when the palette opened. */
export function agentStateFields(row: SidebarAgentRow | undefined, now: number): Partial<PaletteItem> {
  if (!row) return {};
  return {
    ...stateWords(row, now),
    boost: URGENCY[row.state] + (row.state === "needs-you" ? waited(row.since, now) : 0),
    featured: row.state !== "idle",
  };
}
