// What holds Claude Code up, which only its screen says: a request it keeps
// trying again, or a plan's limit it waits out to go on by itself. The twin of
// src-tauri/src/agent_screen_held.rs, which reads it for the phone: keep the two
// in step.

import { RULE } from "./screenTail";

export interface HeldRetry {
  kind: "retry";
  reason: string;
  /** Until the request goes out again. */
  secs: number;
  attempt: number;
  of: number;
}

export interface HeldLimit {
  kind: "limit";
  /** When the turn goes on by itself: "at 4am", "shortly". */
  when: string;
}

export type AgentHeld = HeldRetry | HeldLimit;

// How many rows over the input box, and under it, can say it.
const NEAR = 4;
const RETRY =
  /^\s*[^\s\w]\s+(.+?) · [Rr]etrying in (?:(\d+)m ?)?(\d+) ?s(?:econds?)?…? (?:· |\()attempt (\d+)\/(\d+)/;
const LIMIT = /^\s*Continuing (?:automatically )?(.+?) · esc to cancel/;

export function readHeld(screen: string[]): AgentHeld | null {
  const rows = screen.map((row) => row.trimEnd());
  const rules = rows.flatMap((row, i) => (RULE.test(row) ? [i] : []));
  if (rules.length < 2) return null;
  const above = rows.slice(0, rules[rules.length - 2]).filter(Boolean);
  return readRetry(above.slice(-NEAR)) ?? readLimit(rows.slice(rules[rules.length - 1] + 1).slice(0, NEAR));
}

// The line is its own, or runs over two rows of a narrow terminal.
function readRetry(rows: string[]): HeldRetry | null {
  for (let i = rows.length - 1; i >= 0; i--) {
    const said = RETRY.exec(rows[i]) ?? RETRY.exec(`${rows[i]} ${rows[i + 1]?.trimStart() ?? ""}`);
    if (!said) continue;
    const [, reason, minutes, seconds, attempt, of] = said;
    return { kind: "retry", reason, secs: Number(minutes ?? 0) * 60 + Number(seconds), attempt: Number(attempt), of: Number(of) };
  }
  return null;
}

function readLimit(rows: string[]): HeldLimit | null {
  for (const row of rows) {
    const said = LIMIT.exec(row);
    if (said) return { kind: "limit", when: said[1] };
  }
  return null;
}

export const sameHeld = (a: AgentHeld | null, b: AgentHeld | null) => JSON.stringify(a) === JSON.stringify(b);
