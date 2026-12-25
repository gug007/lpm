import { windowName, withReset } from "./claudePoolText";
import type { LimitWindow } from "./hooks/useAgentLimits";

// From this share of a limit on, account switching starts new sessions
// elsewhere (SWITCH_AT in claude_pool_pick.rs).
const SWITCH_AT = 90;

/** How long a window keeps its account waiting, as its reset (Unix seconds):
 *  0 while it has room, without end when nobody said when it resets. */
export function blockedUntil(win: LimitWindow | undefined): number {
  if (!win || win.usedPercent < 100) return 0;
  return win.resetsAt || Infinity;
}

export interface AccountLimit {
  text: string;
  tone: "red" | "amber";
}

/** The line under an account that has reached a limit or is close to one, from
 *  its live windows: the limit it waits longest for, else the fullest one. */
export function accountLimit(
  live: { fiveHour?: LimitWindow; weekly?: LimitWindow },
  now: number,
  nearAt = SWITCH_AT,
): AccountLimit | null {
  const windows = (["weekly", "fiveHour"] as const).flatMap((id) => {
    const win = live[id];
    return win ? [{ name: windowName(id), win, until: blockedUntil(win) }] : [];
  });
  const hit = windows.filter((w) => w.until > 0).sort((a, b) => b.until - a.until)[0];
  if (hit) {
    const name = hit.name.charAt(0).toUpperCase() + hit.name.slice(1);
    return { text: withReset(`${name} hit`, hit.win.resetsAt, now), tone: "red" };
  }
  const near = windows
    .filter((w) => w.win.usedPercent >= nearAt)
    .sort((a, b) => b.win.usedPercent - a.win.usedPercent)[0];
  if (!near) return null;
  const used = `${Math.round(near.win.usedPercent)}% of ${near.name}`;
  return { text: withReset(used, near.win.resetsAt, now), tone: "amber" };
}
