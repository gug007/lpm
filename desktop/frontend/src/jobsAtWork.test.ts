import { describe, expect, it } from "vitest";
import type { JobAsk } from "./jobAsk";
import { jobsAtWork } from "./jobsAtWork";
import type { JobInfo } from "./jobsFormat";
import { prefixName } from "./peer/markers";

const job = (over: Partial<JobInfo>): JobInfo => ({ id: "bump", label: "Nightly bump", valid: true, enabled: true, ...over });
const ask = (over: Partial<JobAsk>): JobAsk => ({
  id: "a1",
  askedAt: 50,
  status: "open",
  questions: [{ id: "q1", type: "confirm", text: "Go on?" }],
  ...over,
});
const none = () => false;

describe("automations at work", () => {
  it("are listed under each project they run in, and nowhere once they end", () => {
    const running = job({
      targets: ["web", "docs", "app"],
      running: true,
      liveRuns: [{ project: "web", since: 100 }, { project: "docs", since: 90, stopping: true }],
    });
    const places = jobsAtWork([running], none);
    expect(Object.keys(places).sort()).toEqual(["docs", "web"]);
    expect(places.web[0]).toMatchObject({ name: "Nightly bump", state: "working", since: 100, run: "live", stopping: false });
    expect(places.docs[0].stopping).toBe(true);
    expect(jobsAtWork([job({ targets: ["web"] })], none)).toEqual({});
  });

  it("show under the copy a run works in, once the sidebar has it", () => {
    const running = job({ targets: ["web"], running: true, liveRuns: [{ project: "web", since: 1, runningIn: "web-x1" }] });
    expect(jobsAtWork([running], (name) => name === "web-x1")["web-x1"][0].project).toBe("web");
    expect(Object.keys(jobsAtWork([running], none))).toEqual(["web"]);
  });

  it("stay while one waits for an answer, ahead of the ones working", () => {
    const asking = job({ id: "triage", targets: ["web"], ask: ask({ project: "web", at: 70 }) });
    const working = job({ targets: ["web"], running: true, liveRuns: [{ project: "web", since: 10 }] });
    const { web } = jobsAtWork([working, asking], none);
    expect(web.map((j) => [j.jobId, j.state, j.run])).toEqual([
      ["triage", "needs-you", 70],
      ["bump", "working", "live"],
    ]);
    expect(web[0].since).toBe(50);
    expect(web[0].running).toBe(false);
  });

  it("leave out one that runs in no project, on a paired computer too", () => {
    const home = (project: string) => job({ running: true, liveRuns: [{ project, since: 1 }] });
    expect(jobsAtWork([home(""), home(prefixName("abcdef12", ""))], none)).toEqual({});
  });
});
