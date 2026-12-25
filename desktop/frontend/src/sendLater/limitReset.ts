import type { AccountTool } from "../accountTools";
import type { AgentLimitsMap, LimitWindow, ProviderLimits } from "../hooks/useAgentLimits";
import { limitsKey } from "../sidebarUsage";

export type LimitAgent = AccountTool;

// Whose usage limit a prompt can wait out. A terminal over SSH gets no "limit
// resets" pick: its agent's readings are the server's, out of reach. One on a
// paired machine goes by that machine's readings (useLimitReset).
export function limitAgentFor(agent: string, remote: boolean): LimitAgent | null {
  if (remote) return null;
  return agent === "claude" || agent === "codex" ? agent : null;
}

export interface LimitReset {
  // When a prompt set for the reset goes out: just after it, so the first
  // request lands in the fresh window.
  at: number;
  resetsAt: number;
  usedPercent: number;
  agent: string;
  window: "5-hour" | "weekly";
}

const AFTER_RESET_MS = 30_000;

/** When a prompt set for a reset at `resetsAt` (Unix seconds) goes out. */
export const afterReset = (resetsAt: number) => resetsAt * 1000 + AFTER_RESET_MS;

function live(win: LimitWindow | undefined, now: number): LimitWindow | undefined {
  return win && win.resetsAt > 0 && win.resetsAt * 1000 > now ? win : undefined;
}

// The readings for the account this terminal's agent runs as ("default" is the
// main login).
export function limitsEntryFor(
  limits: AgentLimitsMap,
  agent: LimitAgent,
  account: string,
): ProviderLimits | undefined {
  return (
    limits[limitsKey(agent, account)] ??
    Object.values(limits).find((v) => v.provider === agent && (v.accountId || "default") === account)
  );
}

// When the limit holding this agent back resets. A used-up window decides it —
// the weekly one can be what blocks — otherwise the 5-hour window does. Null
// when there's no live reading to go by.
export function limitResetFor(
  entry: ProviderLimits | undefined,
  agent: LimitAgent,
  now: number,
): LimitReset | null {
  if (!entry || entry.noLimits) return null;
  const windows: [LimitReset["window"], LimitWindow][] = [];
  const five = live(entry.fiveHour, now);
  const weekly = live(entry.weekly, now);
  if (five) windows.push(["5-hour", five]);
  if (weekly) windows.push(["weekly", weekly]);
  const exhausted = windows.filter(([, w]) => w.usedPercent >= 100);
  const pick = exhausted.length
    ? exhausted.reduce((a, b) => (b[1].resetsAt > a[1].resetsAt ? b : a))
    : windows.find(([name]) => name === "5-hour");
  if (!pick) return null;
  const [window, win] = pick;
  return {
    at: afterReset(win.resetsAt),
    resetsAt: win.resetsAt * 1000,
    usedPercent: win.usedPercent,
    agent: agent === "claude" ? "Claude" : "Codex",
    window,
  };
}
