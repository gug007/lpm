import type { SidebarAgentRow } from "./sidebarAgents";

/** The tab being read when it is one of `rows` but none of the `shown` ones,
 *  so the row they're folded under has to say so; otherwise null. */
export function foldedReading(
  terminalId: string | null,
  rows: SidebarAgentRow[],
  shown: SidebarAgentRow[],
): string | null {
  return terminalId !== null && rows.some((r) => r.terminalId === terminalId && !shown.includes(r)) ? terminalId : null;
}
