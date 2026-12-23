import { actionsRunId } from "./prChecks";
import type { PrCheck } from "./types";

/** Whether the checks menu can show why `check` failed: only a GitHub Actions
 *  run or a GitLab job keeps a log the Mac can read, as on the phone. */
export function hasReadableLog(check: PrCheck): boolean {
  return check.state === "fail" && actionsRunId(check.url) !== null;
}

const FAILURE = /^\s*(error\b|fail(ed|ure)?\b|✗|✕|×|●|panicked\b|thread '.*' panicked)|\.\.\. FAILED$/i;

// Mixed toward the terminal's own text, so they read on a light or dark terminal theme.
export const LOG_TEXT = "text-[color-mix(in_srgb,var(--terminal-fg)_85%,var(--terminal-bg))]";
export const FAILURE_TEXT = "text-[color-mix(in_srgb,var(--accent-red)_70%,var(--terminal-fg))]";

/** A log line saying what went wrong, drawn in red. */
export function isFailureLine(line: string): boolean {
  return FAILURE.test(line);
}
