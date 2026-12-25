import { describe, expect, it } from "vitest";
import {
  jobIn,
  liveRunsOf,
  liveRunsTitle,
  replyInThread,
  stopChoice,
  stopKey,
  stoppingNote,
  withStops,
  type JobLiveRun,
} from "./jobLiveRuns";
import type { JobInfo, JobThread } from "./jobsFormat";

const NOW = 1_000_000_000;
const ago = (mins: number) => NOW / 1000 - mins * 60;
const label = (name: string) => name;

const job = (fields: Partial<JobInfo> = {}): JobInfo => ({ id: "bump", valid: true, enabled: true, ...fields });
const runningIn = (...projects: (string | JobLiveRun)[]): JobInfo => {
  const liveRuns = projects.map((p) => (typeof p === "string" ? { project: p, since: ago(4) } : p));
  return job({
    running: true,
    runningSince: ago(4),
    targets: ["saas-app", "docs-site", "mobile"],
    runningCount: liveRuns.length,
    liveRuns,
  });
};

describe("a job's live runs", () => {
  it("shows a page its own project's run, not another's", () => {
    const shared = runningIn("saas-app", { project: "docs-site", since: ago(1), runningStep: "copy" });
    expect(jobIn(shared, "docs-site")).toMatchObject({ running: true, runningSince: ago(1), runningStep: "copy" });
    expect(jobIn(shared, "saas-app").runningStep).toBeUndefined();
    expect(jobIn(shared, "mobile")).toMatchObject({ running: false, runningSince: undefined });
  });

  it("works out an older lpm's run where only one project can have it", () => {
    const alone = job({ running: true, runningSince: ago(2), targets: ["web"] });
    expect(liveRunsOf(alone)).toMatchObject([{ project: "web", since: ago(2), unexplained: true }]);
    const shared = job({ running: true, runningCount: 2, targets: ["web", "api"] });
    expect(liveRunsOf(shared)).toBeNull();
    expect(jobIn(shared, "web").running).toBe(true);
    expect(stopChoice(shared, "web", label)).toEqual({ label: "Stop all 2" });
  });

  it("says where it runs", () => {
    const title = (j: JobInfo, project = "saas-app") => liveRunsTitle(project, liveRunsOf(j)!, NOW, label);
    expect(title(runningIn("saas-app"))).toBe("Running — 4m");
    expect(title(runningIn("saas-app", "docs-site"))).toBe("Running here and in 1 more project — 4m");
    expect(title(runningIn("saas-app", "docs-site", "mobile"))).toBe("Running here and in 2 more projects — 4m");
    expect(title(runningIn("docs-site"))).toBe("Running in docs-site — 4m");
    expect(title(runningIn("docs-site", "mobile"))).toBe("Running in 2 other projects — 4m");
    const stopping = { project: "saas-app", since: ago(4), stopping: true };
    expect(title(runningIn(stopping))).toBe("Stopping…");
    expect(title(runningIn(stopping, "mobile"))).toBe("Stopping here, still running in 1 more project");
  });

  it("offers one Stop for every run, and names the project of a single one elsewhere", () => {
    expect(stopChoice(runningIn("saas-app"), "saas-app", label)).toEqual({ label: "Stop", project: "saas-app" });
    expect(stopChoice(runningIn("docs-site"), "saas-app", label)).toEqual({
      label: "Stop in docs-site",
      project: "docs-site",
    });
    expect(stopChoice(runningIn("saas-app", "docs-site", "mobile"), "saas-app", label)).toEqual({
      label: "Stop all 3",
    });
    const all = runningIn(
      { project: "saas-app", stopping: true },
      { project: "docs-site", stopping: true },
    );
    expect(stopChoice(all, "saas-app", label)).toEqual({ label: "Stop all 2", disabled: true });
  });

  it("explains a stop that waits for the copy, in the words of what the job runs", () => {
    const copying: JobLiveRun = { project: "saas-app", runningStep: "copy", stopping: true };
    const note = (fields: Partial<JobInfo>, run = copying) =>
      stoppingNote(jobIn({ ...runningIn(run), ...fields }, "saas-app"));
    expect(note({ runKind: "prompt" })).toBe("It ends as soon as the project is copied. The agent won't start.");
    expect(note({ runKind: "cmd" })).toBe("It ends as soon as the project is copied. The command won't start.");
    expect(note({}, { ...copying, stopping: false })).toBe("");
    expect(note({}, { ...copying, runningStep: undefined })).toBe("");
  });

  it("marks only the run a stop was pressed for, not the next one there", () => {
    const pressed = new Map([[stopKey("saas-app", "bump"), ago(4)]]);
    const stopping = (j: JobInfo) => withStops(j, pressed).liveRuns?.map((r) => r.stopping === true);
    expect(stopping(runningIn("saas-app", "docs-site"))).toEqual([true, false]);
    expect(stopping(runningIn({ project: "saas-app", since: ago(1) }))).toEqual([false]);
  });

  it("knows the conversation a reply belongs to", () => {
    const thread: JobThread = {
      root: { at: 100, result: "completed" },
      replies: [{ at: 200, result: "completed", follows: 100 }],
    };
    const run = { project: "web", follows: 200, question: "And the docs?" };
    expect(replyInThread(thread, run)).toEqual({ text: "And the docs?", follows: 200 });
    expect(replyInThread(thread, { ...run, follows: 300 })).toBeNull();
    expect(replyInThread(thread, { project: "web" })).toBeNull();
  });
});
