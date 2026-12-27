import { PAUSED_LABEL } from "./agentPause";
import { AGENT_STATE_LABEL } from "./agentStatus";
import type { OpenAgent } from "./openAgents";
import type { SidebarAgentRow } from "./sidebarAgents";

const NO_STATUS_LABEL = "No status";
export const SCHEDULED_LABEL = "Scheduled";
export const SCHEDULED_NOTE = "Starts again by itself. Closing the tab ends that";

/** An open agent as the sidebar's card lists it. */
export interface OpenAgentLine extends OpenAgent {
  /** What it is doing, in a word. */
  word: string;
  /** Nothing to do and nothing left to read. */
  idle: boolean;
  /** Nothing says whether it is at work. */
  unsure: boolean;
  /** What it reports, where it does. */
  row?: SidebarAgentRow;
}

/** A project's open agents with what each is doing, from the rows the sidebar
 *  lists under it. One without a row, or already looked at, is idle, unless it
 *  has something scheduled or never reports: then nothing says whether it is at
 *  work. */
export function openAgentLines(agents: readonly OpenAgent[], rows: readonly SidebarAgentRow[]): OpenAgentLine[] {
  const byTerminal = new Map(rows.map((r) => [r.terminalId, r]));
  return agents.map((agent) => {
    const row = byTerminal.get(agent.terminalId);
    const quiet = !row || row.seenAt !== undefined || row.state === "idle";
    const unsure = quiet && !agent.reports;
    const idle = quiet && agent.reports && !agent.scheduled;
    const quietWord = unsure ? NO_STATUS_LABEL : idle ? AGENT_STATE_LABEL.idle : SCHEDULED_LABEL;
    return {
      ...agent,
      title: agent.title || row?.title || "Agent",
      word: quiet ? quietWord : row.pause ? PAUSED_LABEL : AGENT_STATE_LABEL[row.state],
      idle,
      unsure,
      row,
    };
  });
}

/** The ones Close idle agents takes: a pinned tab stays until it is unpinned. */
export function closableIdle(lines: readonly OpenAgentLine[]): string[] {
  return lines.filter((l) => l.idle && !l.pinned).map((l) => l.terminalId);
}
