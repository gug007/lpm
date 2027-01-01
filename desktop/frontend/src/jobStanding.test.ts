import { describe, expect, it } from "vitest";
import type { JobAsk } from "./jobAsk";
import { failedStreak, jobFailed, jobNext, jobOnHold, jobStanding } from "./jobStanding";
import type { JobInfo } from "./jobsFormat";

const job = (over: Partial<JobInfo> = {}): JobInfo => ({
  id: "triage",
  valid: true,
  enabled: true,
  schedule: { mode: "calendar", atMinutes: 540, days: [] },
  nextFireAt: 4_102_444_800,
  ...over,
});
const ask = (over: Partial<JobAsk> = {}): JobAsk => ({ id: "q", askedAt: 1, status: "open", questions: [], ...over });

describe("failedStreak", () => {
  const run = (at: number, result: string, verified?: boolean) => ({ at, result, verified });

  it("counts back to the last run that worked, past the ones stopped by hand", () => {
    const recentRuns = [
      run(1, "completed"),
      run(5, "error"),
      run(2, "completed", false),
      run(4, "canceled"),
      run(3, "timed-out"),
    ];
    expect(failedStreak(job({ recentRuns }))).toEqual({ count: 3, workedAt: 1 });
    expect(failedStreak(job({ recentRuns: [run(1, "error"), run(2, "nothing-to-do")] }))).toEqual({
      count: 0,
      workedAt: 2,
    });
  });

  it("only says it never worked when every run is known", () => {
    const recentRuns = [run(10, "error"), run(20, "error")];
    expect(failedStreak(job({ recentRuns, runsSince: 5 }))).toEqual({ count: 2, workedAt: null });
    expect(failedStreak(job({ recentRuns, runsSince: 10 }))).toEqual({ count: 2 });
    expect(failedStreak(job({ recentRuns }))).toEqual({ count: 2 });
    expect(failedStreak(job())).toEqual({ count: 0 });
  });

  it("takes a run that found nothing as one that worked", () => {
    const recentRuns = [run(10, "error"), run(30, "error")];
    expect(failedStreak(job({ recentRuns, quietAt: 20 }))).toEqual({ count: 1, workedAt: 20 });
    expect(jobStanding(job({ lastResult: "error", lastRunAt: 30, quietAt: 20 }))).toBe("failed");
    expect(jobStanding(job({ lastResult: "error", lastRunAt: 30, quietAt: 40 }))).toBeNull();
  });
});

describe("jobStanding", () => {
  it("puts a setup that can't run first, then a question, then the last run", () => {
    expect(jobStanding(job({ valid: false, ask: ask(), lastResult: "error" }))).toBe("cant-run");
    expect(jobStanding(job({ ask: ask(), lastResult: "error" }))).toBe("needs-you");
    expect(jobStanding(job({ lastResult: "completed", lastVerified: false }))).toBe("checks-failed");
    expect(jobStanding(job({ lastResult: "timed-out" }))).toBe("failed");
  });

  it("has nothing to say of a good run, one going now, or one that's off", () => {
    expect(jobStanding(job({ lastResult: "completed", lastVerified: true }))).toBeNull();
    expect(jobStanding(job({ lastResult: "error", running: true }))).toBeNull();
    expect(jobStanding(job({ lastResult: "error", enabled: false }))).toBeNull();
  });

  it("takes a finished run as good when an older lpm doesn't say how its checks went", () => {
    expect(jobStanding(job({ lastResult: "completed" }))).toBeNull();
  });

  it("counts everything that failed or can't run as failed, but not a question", () => {
    expect(jobFailed(job({ valid: false }))).toBe(true);
    expect(jobFailed(job({ lastResult: "completed", lastVerified: false }))).toBe(true);
    expect(jobFailed(job({ lastResult: "error" }))).toBe(true);
    expect(jobFailed(job({ lastResult: "error", ask: ask() }))).toBe(false);
  });
});

describe("jobOnHold", () => {
  it("is held by a question, but not one asked under a key or already answered", () => {
    expect(jobOnHold(job({ ask: ask() }))).toBe(true);
    expect(jobOnHold(job({ asks: [ask({ key: "chat-1" })] }))).toBe(false);
    expect(jobOnHold(job({ ask: ask({ status: "answered" }) }))).toBe(false);
  });

  it("isn't held while another of its projects still runs", () => {
    const shared = job({ targets: ["web", "api"], asks: [ask({ project: "web" })] });
    expect(jobOnHold(shared)).toBe(false);
    expect(jobOnHold(shared, "web")).toBe(true);
    expect(jobOnHold(shared, "api")).toBe(false);
    expect(jobOnHold({ ...shared, archivedTargets: ["api"] })).toBe(true);
    expect(jobOnHold({ ...shared, asks: [ask({ project: "web" }), ask({ id: "r", project: "api" })] })).toBe(true);
  });
});

describe("a job held up by the copy its last run left", () => {
  const copy = (project: string) => ({ project, copy: `${project}-2`, copyName: `${project}-2` });

  it("is on hold only when every project it runs in waits", () => {
    const shared = job({ targets: ["web", "api"], holds: [copy("web")] });
    expect(jobOnHold(shared)).toBe(false);
    expect(jobOnHold(shared, "web")).toBe(true);
    expect(jobOnHold({ ...shared, asks: [ask({ project: "api" })] })).toBe(true);
    expect(jobOnHold({ ...shared, archivedTargets: ["api"] })).toBe(true);
    expect(jobNext({ ...shared, holds: [copy("web"), copy("api")] })).toEqual({ kind: "hold", byCopy: true });
  });

  it("asks for an answer first, but not for one another project waits on", () => {
    const both = job({ targets: ["web", "api"], holds: [copy("web")], asks: [ask({ project: "api" })] });
    expect(jobNext(both)).toEqual({ kind: "hold" });
    expect(jobNext(both, "web")).toEqual({ kind: "hold", byCopy: true });
    expect(jobNext(both, "api")).toEqual({ kind: "hold" });
  });

  it("promises its next run again once the copy is gone", () => {
    expect(jobNext(job({ targets: ["web"], holds: [] }))?.kind).toBe("run");
  });
});

describe("jobNext", () => {
  it("says on hold in place of the next run until the question is answered", () => {
    expect(jobNext(job({ ask: ask() }))).toEqual({ kind: "hold" });
    expect(jobNext(job())?.kind).toBe("run");
  });

  it("promises nothing for one that's off, archived or can't run", () => {
    expect(jobNext(job({ enabled: false, ask: ask() }))).toBeNull();
    expect(jobNext(job({ valid: false }))).toBeNull();
    expect(jobNext(job({ targets: ["web"], archivedTargets: ["web"] }))).toBeNull();
  });

  it("keeps Manual on one that only runs when asked", () => {
    expect(jobNext(job({ schedule: { mode: "manual" }, nextFireAt: null, ask: ask() }))).toEqual({ kind: "manual" });
  });
});

it("names the run left out beside the one after it, until its time", () => {
  const ahead = job({ skips: 4_102_358_400 });
  expect(jobNext(ahead)).toMatchObject({ kind: "run", skips: expect.stringMatching(/^Skips \S/) });
  expect(jobNext(job({ skips: 1_000 }))).not.toHaveProperty("skips");
});
