import { readLocalJson, writeLocalJson } from "../localJson";

const KEY = "lpm:support:kept-report:v1";

let kept: string | null = null;

// A report left behind when its chat's Update restarts lpm, so the support
// window has it ready if the update didn't fix the bug.
export function keepReport(text: string): void {
  writeLocalJson(KEY, text);
}

/** The kept report, read once: it stays this session's until sent or dropped. */
export function keptReport(): string {
  if (kept !== null) return kept;
  kept = readLocalJson(KEY, (v) => (typeof v === "string" ? v : undefined), "");
  if (kept) writeLocalJson(KEY, "");
  return kept;
}

export function dropKeptReport(): void {
  kept = "";
}
