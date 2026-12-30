import { beforeEach, describe, expect, it, vi } from "vitest";

const steps: string[] = [];
let refusal: string | null = null;

const forget = (name: string) => async (...args: unknown[]) => {
  if (refusal) throw new Error(refusal);
  steps.push(`${name} ${args.join(" ")}`);
};

vi.mock("../bridge/commands", async (original) => ({
  ...(await original<object>()),
  ClearJobState: forget("forget"),
  ClearJobStateGlobal: forget("forget shared"),
  PeerInvoke: async (host: string, command: string) => void steps.push(`${host}: ${command}`),
}));

vi.mock("./yamlQueue", async (original) => ({
  ...(await original<object>()),
  editProjectDoc: async () => void steps.push("config"),
  editGlobalDoc: async () => void steps.push("shared config"),
}));

const { removeJob } = await import("./jobsConfig");

describe("removeJob", () => {
  beforeEach(() => {
    steps.length = 0;
    refusal = null;
  });

  it("keeps the automation when a copy with unsaved work stops the removal", async () => {
    refusal = "Nothing was removed: web-1 has 1 untracked file.";
    for (const source of ["project", "global"]) {
      await expect(removeJob({ source, id: "tidy" }, "web", true)).rejects.toThrow(refusal);
    }
    expect(steps).toEqual([]);
  });

  it("removes the copies before the config, and what a late run left after it", async () => {
    await removeJob({ source: "project", id: "tidy" }, "web", true);
    expect(steps).toEqual(["forget web tidy true", "config", "forget web tidy true"]);
  });

  it("forgets a shared automation again on a computer that needs its config gone first", async () => {
    await removeJob({ source: "global", id: "tidy", host: "mini" }, "web", true);
    expect(steps).toEqual([
      "mini: clear_job_state_global",
      "mini: host_global_job_delete",
      "mini: clear_job_state_global",
    ]);
  });

  it("goes straight to the config when the copies stay", async () => {
    await removeJob({ source: "global", id: "tidy" }, "web", false);
    expect(steps).toEqual(["shared config", "forget shared tidy false"]);
  });
});
