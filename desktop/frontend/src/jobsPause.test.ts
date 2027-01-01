import { beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({ PauseJobs: vi.fn(), ResumeJobs: vi.fn(), PeerInvoke: vi.fn() }));
const toasted = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("../bridge/commands", () => bridge);
vi.mock("./notifications/toast", () => ({ toast: toasted }));

import type { JobInfo } from "./jobsFormat";
import { jobOccurrences } from "./jobsOccurrences";
import { isPausedAt, pausedComputers, pausedUntil, pauseChoices, pauseJobsOn, resumeJobsOn } from "./jobsPause";
import { jobNext } from "./jobStanding";

const now = new Date(2026, 11, 28, 10, 12);
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime() / 1000;
const job = (over: Partial<JobInfo> = {}): JobInfo => ({
  id: "ci",
  valid: true,
  enabled: true,
  schedule: { mode: "calendar", atMinutes: 120, days: [] },
  nextFireAt: at(29, 2),
  ...over,
});

describe("pauseChoices", () => {
  it("says until when, and how many runs that skips", () => {
    const triage = job({ schedule: { mode: "cron", cron: "0 9 * * *" }, nextFireAt: at(29, 9) });
    expect(pauseChoices([job(), triage], now.getTime())).toEqual([
      { label: "For an hour", note: "Until 11:12", until: at(28, 11, 12) },
      { label: "Until tomorrow morning", note: "Until 09:00, 1 run skipped", until: at(29, 9) },
      { label: "Until I resume them", note: "Nothing starts by itself" },
    ]);
  });

  it("counts each run of a tight schedule, and none of one that wouldn't have run", () => {
    const often = job({ schedule: { mode: "interval", everySecs: 1800 }, nextFireAt: at(28, 10, 30) });
    expect(pauseChoices([often], now.getTime())[0].note).toBe("Until 11:12, 2 runs skipped");
    expect(pauseChoices([{ ...often, enabled: false }], now.getTime())[0].note).toBe("Until 11:12");
    const everyMinute = job({ schedule: { mode: "interval", everySecs: 60 }, nextFireAt: at(28, 10, 13) });
    expect(pauseChoices([everyMinute], now.getTime())[1].note).toBe("Until 09:00, hundreds of runs skipped");
  });

  it("leaves out a run that is skipped already, and only one it counted", () => {
    const skipped = job({ skips: at(29, 2, 3), nextFireAt: at(30, 2) });
    expect(pauseChoices([skipped], now.getTime())[1].note).toBe("Until 09:00");
    const held = job({ schedule: { mode: "calendar", atMinutes: 610, days: [] }, skips: at(28, 10, 14), nextFireAt: at(29, 10, 10) });
    expect(pauseChoices([held], now.getTime())[0].note).toBe("Until 11:12");
    const often = job({ schedule: { mode: "interval", everySecs: 1800 }, skips: at(28, 10, 30), nextFireAt: at(28, 11) });
    expect(pauseChoices([often], now.getTime())[0].note).toBe("Until 11:12, 1 run skipped");
  });

  it("offers the coming morning after midnight", () => {
    const night = new Date(2026, 11, 29, 1, 0).getTime();
    expect(pauseChoices([], night)[1]).toMatchObject({ label: "Until this morning", until: at(29, 9) });
  });
});

it("says until when in a few words", () => {
  expect(pausedUntil({ until: at(28, 11, 12) }, now)).toBe("until 11:12");
  expect(pausedUntil({ until: at(29, 9) }, now)).toBe("until tomorrow at 09:00");
  expect(pausedUntil({}, now)).toBe("");
});

it("tells every computer paused from only some", () => {
  const there = job({ host: "studio", paused: { until: 200 } });
  expect(pausedComputers([job(), there], 100)).toEqual({ paused: [{ host: "studio", until: 200 }], all: false });
  expect(pausedComputers([job({ paused: {} }), there], 100).all).toBe(true);
  expect(pausedComputers([there], 200)).toEqual({ paused: [], all: false });
  expect(pausedComputers([job({ paused: {} }), job({ host: "studio", offline: true })], 100).all).toBe(true);
  expect(pausedComputers([], 100).all).toBe(false);
});

it("reads Paused where the next run stood, and only for one that would start by itself", () => {
  const paused = { until: at(29, 9) };
  expect(jobNext(job({ paused }))).toEqual({ kind: "paused", until: paused.until });
  expect(jobNext(job({ paused, schedule: { mode: "event", on: "ciFailed", atMost: "commit" } as JobInfo["schedule"] }))?.kind).toBe("paused");
  expect(jobNext(job({ paused, schedule: { mode: "manual" } }))).toEqual({ kind: "manual" });
  expect(jobNext(job({ paused, enabled: false }))).toBeNull();
  expect(isPausedAt(job({ paused }), paused.until)).toBe(false);
});

it("marks the runs of the week it skips", () => {
  const from = now.getTime() / 1000;
  const { occurrences } = jobOccurrences(job({ paused: { until: at(29, 9) } }), { from, to: at(31, 0) }, from, "k");
  expect(occurrences.map((o) => o.state)).toEqual(["paused", "due"]);
});

describe("pausing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const call of Object.values(bridge)) call.mockResolvedValue(undefined);
  });

  it("reaches every computer, and says which one couldn't", async () => {
    bridge.PeerInvoke.mockRejectedValueOnce("unknown command");
    await pauseJobsOn([undefined, "studio"], 500, () => "Studio");
    expect(bridge.PauseJobs).toHaveBeenCalledWith(500);
    expect(bridge.PeerInvoke).toHaveBeenCalledWith("studio", "pause_jobs", { until: 500 });
    expect(toasted.error).toHaveBeenCalledWith("Couldn't pause the automations on Studio: unknown command");
  });

  it("lasts until resumed without a time", async () => {
    await pauseJobsOn([undefined], undefined, () => "");
    expect(bridge.PauseJobs).toHaveBeenCalledWith(null);
    await resumeJobsOn([undefined, "studio"], () => "Studio");
    expect(bridge.ResumeJobs).toHaveBeenCalled();
    expect(bridge.PeerInvoke).toHaveBeenCalledWith("studio", "resume_jobs", {});
  });
});
