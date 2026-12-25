import { describe, expect, it } from "vitest";
import { jobScopeLabel, rowProject, sortJobsForList, targetsOfRow } from "./jobsList";
import type { JobInfo } from "./jobsFormat";

const job = (over: Partial<JobInfo> & { project?: string }): JobInfo & { project?: string } => ({
  id: over.id ?? "job",
  valid: true,
  enabled: true,
  ...over,
});

describe("sortJobsForList", () => {
  it("puts unread ahead of read, whatever their run times", () => {
    const rows = [
      job({ id: "read-recent", lastRunAt: 500 }),
      job({ id: "unread-old", lastRunAt: 100, unread: 1 }),
    ];
    expect(sortJobsForList(rows).map((r) => r.id)).toEqual([
      "unread-old",
      "read-recent",
    ]);
  });

  it("leads with a job waiting on the user's answer", () => {
    const ask = { id: "a", askedAt: 1, status: "open", questions: [] };
    const rows = [
      job({ id: "unread", lastRunAt: 900, unread: 2 }),
      job({ id: "waiting", lastRunAt: 100, unread: 1, ask }),
    ];
    expect(sortJobsForList(rows).map((r) => r.id)).toEqual(["waiting", "unread"]);
  });

  it("lists the ones that can't run right after the ones that need an answer", () => {
    const ask = { id: "a", askedAt: 1, status: "open", questions: [] };
    const rows = [
      job({ id: "unread", lastRunAt: 900, unread: 2 }),
      job({ id: "failed", lastRunAt: 800, lastResult: "error" }),
      job({ id: "broken", valid: false }),
      job({ id: "waiting", lastRunAt: 100, ask }),
    ];
    expect(sortJobsForList(rows).map((r) => r.id)).toEqual(["waiting", "broken", "unread", "failed"]);
  });

  it("orders each half by newest activity, then by name", () => {
    const rows = [
      job({ id: "b", label: "B" }),
      job({ id: "older", lastRunAt: 100 }),
      job({ id: "a", label: "A" }),
      job({ id: "newer", lastRunAt: 900 }),
    ];
    expect(sortJobsForList(rows).map((r) => r.id)).toEqual([
      "newer",
      "older",
      "a",
      "b",
    ]);
  });

  it("keeps a running job above idle ones of the same read state", () => {
    const rows = [
      job({ id: "idle", lastRunAt: 900 }),
      job({ id: "live", running: true, lastRunAt: 100 }),
    ];
    expect(sortJobsForList(rows).map((r) => r.id)).toEqual(["live", "idle"]);
  });
});

describe("jobScopeLabel", () => {
  const upper = (name: string) => name.toUpperCase();

  it("names the one project a job runs in", () => {
    expect(jobScopeLabel(job({ targets: ["lpm"] }), 4, upper)).toBe("LPM");
  });

  it("counts several, and says All projects when that is all of them", () => {
    expect(jobScopeLabel(job({ targets: ["a", "b"] }), 4, upper)).toBe("2 projects");
    expect(jobScopeLabel(job({ targets: ["a", "b"] }), 2, upper)).toBe("All projects");
  });

  it("calls a standalone job's scope No project", () => {
    expect(jobScopeLabel(job({ standalone: true }), 4, upper)).toBe("No project");
  });
});

describe("a paired machine's standalone job", () => {
  it("runs in that machine's home folder, so its commands go there", () => {
    const here = job({ standalone: true, targets: [] });
    const there = job({ standalone: true, targets: [], host: "abcdef12" });
    expect(targetsOfRow(here)).toEqual([""]);
    expect(rowProject(here)).toBe("");
    expect(targetsOfRow(there)).toEqual(["peer-abcdef12-"]);
    expect(rowProject(there)).toBe("peer-abcdef12-");
  });
});
