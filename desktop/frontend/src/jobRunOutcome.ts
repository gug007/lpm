import { jobResultLabel, jobResultTone, type JobResultTone } from "./jobsFormat";

// How a run ended for whoever reads about it: one that finished but didn't pass
// the job's own check went wrong too. A computer on an older lpm doesn't say how
// the checks went, so there a finished run counts as a good one.
export type RunTrouble = "checks-failed" | "failed";

export function runTrouble(result: string | undefined, verified: boolean | undefined): RunTrouble | null {
  if (result === "completed" && verified === false) return "checks-failed";
  return jobResultTone(result) === "error" ? "failed" : null;
}

export const CHECKS_FAILED_LABEL = "Checks failed";

export function runOutcomeLabel(result: string | undefined, verified: boolean | undefined): string {
  return runTrouble(result, verified) === "checks-failed" ? CHECKS_FAILED_LABEL : jobResultLabel(result);
}

export function runOutcomeTone(result: string | undefined, verified: boolean | undefined): JobResultTone {
  return runTrouble(result, verified) ? "error" : jobResultTone(result);
}
