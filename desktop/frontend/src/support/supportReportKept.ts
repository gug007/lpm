import { readLocalJson, writeLocalJson } from "../localJson";

const KEY = "lpm:support:kept-report:v1";

let taken = false;

// A report left behind when its chat's Update restarts lpm, so the support
// window has it ready if the update didn't fix the bug.
export function keepReport(text: string): void {
  writeLocalJson(KEY, text);
}

/** The report the last lpm kept, once: one kept by this lpm is for the next. */
export function takeKeptReport(): string {
  if (taken) return "";
  taken = true;
  const kept = readLocalJson(KEY, (v) => (typeof v === "string" ? v : undefined), "");
  if (kept) writeLocalJson(KEY, "");
  return kept;
}
