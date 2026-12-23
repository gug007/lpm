// What a run's tests came to, read from the tool's output by the computer that
// ran it (src-tauri/src/testreport.rs).
export interface TestReport {
  // "5 failed, 1 not run"; empty when nothing did.
  failedLabel: string;
  // "4 passed"; empty when nothing did.
  passedLabel: string;
  failures: TestFailure[];
  passes: TestPass[];
  // What a list leaves out, under it.
  failuresNote?: string;
  passesNote?: string;
  // The command that runs only what failed, where there's a safe one.
  rerun?: string;
}

export interface TestFailure {
  name: string;
  file?: string;
  line?: number;
  message: string;
  // "Not run" for a file that never got to its tests, "Error" for a test that
  // couldn't be set up.
  tag?: string;
}

export interface TestPass {
  name: string;
  // How many tests a file stands for.
  count?: number;
}

export type ReportTab = "failed" | "passed" | "output";

export function reportTabs(report: TestReport): { tab: ReportTab; label: string }[] {
  const tabs: { tab: ReportTab; label: string }[] = [];
  if (report.failedLabel) tabs.push({ tab: "failed", label: report.failedLabel });
  if (report.passedLabel) tabs.push({ tab: "passed", label: report.passedLabel });
  tabs.push({ tab: "output", label: "Output" });
  return tabs;
}

// What failed comes first. A run that failed with no test to blame, such as one
// under its coverage limit, says why only in its output.
export function openingTab(report: TestReport, success: boolean): ReportTab {
  if (report.failures.length > 0) return "failed";
  return success && report.passes.length > 0 ? "passed" : "output";
}
