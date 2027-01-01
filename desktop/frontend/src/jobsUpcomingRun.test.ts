import { describe, expect, it } from "vitest";
import { describeFirstRun } from "./jobsFirstRun";
import type { JobInfo, JobSchedule } from "./jobsFormat";
import { jobOccurrences } from "./jobsOccurrences";
import { agendaAhead } from "./scheduleBoard";

const at = (day: number, hour: number, min = 0) =>
  Math.floor(new Date(2026, 7, 24 + day, hour, min).getTime() / 1000);
const TODAY = { from: at(0, 0), to: at(1, 0) - 1 };

const daily: JobSchedule = { mode: "calendar", atMinutes: 600, days: [] };
const window: JobSchedule = { mode: "calendar", atMinutes: 540, untilMinutes: 1020, days: [] };

const job = (over: Partial<JobInfo>): JobInfo => ({ id: "j", valid: true, enabled: true, ...over });
const ran = (...times: number[]) => times.map((t) => ({ at: t, result: "completed" }));

const today = (j: JobInfo, now: number) =>
  jobOccurrences(j, TODAY, now, "k").occurrences.map((o) => [o.at, o.state, o.count]);
const agenda = (j: JobInfo, now: number) =>
  agendaAhead([j], now, 24, (x) => x.id).map((o) => [o.at, o.count]);

describe("a set time whose run is held back a few minutes", () => {
  const held = job({ schedule: daily, nextFireAt: at(0, 10, 4), recentRuns: [] });

  it("is still due, on the board and in the hours ahead", () => {
    expect(today(held, at(0, 10, 2))).toEqual([[at(0, 10), "due", 1]]);
    expect(agenda(held, at(0, 10, 2))[0]).toEqual([at(0, 10), 1]);
  });

  it("was missed once the next run is another day's", () => {
    const missed = { ...held, nextFireAt: at(1, 10) };
    expect(today(missed, at(0, 10, 2))).toEqual([[at(0, 10), "past", 1]]);
    expect(agenda(missed, at(0, 10, 2))).toEqual([[at(1, 10), 1]]);
  });
});

describe("a run started by hand shortly before a set time", () => {
  it("doesn't take the place of the run still to come", () => {
    const j = job({ schedule: daily, nextFireAt: at(0, 10), recentRuns: ran(at(0, 9, 50)) });
    expect(today(j, at(0, 9, 55))).toEqual([
      [at(0, 9, 50), "ran", 1],
      [at(0, 10), "due", 1],
    ]);
  });
});

describe("a time drawn from a window", () => {
  const now = at(0, 12);

  it("is over for the day once it ran", () => {
    const j = job({ schedule: window, nextFireAt: at(1, 11), recentRuns: ran(at(0, 11, 30)) });
    expect(today(j, now)).toEqual([[at(0, 11, 30), "ran", 1]]);
    expect(agenda(j, now)).toEqual([[at(1, 9), 1]]);
  });

  it("shows the run's own time, not the window's end", () => {
    const j = job({ schedule: window, nextFireAt: at(1, 11), recentRuns: ran(at(0, 11, 30)) });
    expect(jobOccurrences(j, TODAY, now, "k").occurrences[0].untilAt).toBeUndefined();
  });

  it("keeps the runs of the day still to come beside those done", () => {
    const j = job({
      schedule: { ...window, times: 3 } as JobSchedule,
      nextFireAt: at(0, 14),
      recentRuns: ran(at(0, 10)),
    });
    expect(today(j, now)).toEqual([
      [at(0, 9), "due", 2],
      [at(0, 10), "ran", 1],
    ]);
    expect(agenda(j, now)[0]).toEqual([at(0, 9), 2]);
  });

  it("says nothing of a time that went by before the job was made", () => {
    const j = job({ schedule: window, nextFireAt: at(1, 11), recentRuns: [], runsSince: at(0, 11) });
    expect(today(j, now)).toEqual([]);
  });

  it("may first run today when it's made inside the window", () => {
    const run = describeFirstRun(window, "First run", new Date(2026, 7, 24, 12));
    expect(run?.first).toMatch(/^Earliest run .*24.* before 17:00$/);
  });
});

describe("a job that runs every few minutes", () => {
  it("takes one row of the hours ahead", () => {
    const j = job({ schedule: { mode: "interval", everySecs: 300 }, nextFireAt: at(0, 12, 3) });
    expect(agenda(j, at(0, 12))).toEqual([[at(0, 12, 3), 288]]);
    const hourly = job({ schedule: { mode: "cron", cron: "0 * * * *" } });
    expect(agenda(hourly, at(0, 12, 30))).toHaveLength(24);
  });
});

describe("a run left out", () => {
  const skipped = job({ schedule: daily, skips: at(0, 10), nextFireAt: at(1, 10), recentRuns: [] });

  it("is marked on the board and isn't among the hours ahead", () => {
    expect(today(skipped, at(0, 8))).toEqual([[at(0, 10), "skipped", 1]]);
    expect(agenda(skipped, at(0, 11))).toEqual([[at(1, 10), 1]]);
    expect(agenda(skipped, at(0, 8))).toEqual([]);
  });

  it("stays marked once its time has gone by, and a run by hand nearby is its own", () => {
    expect(today(skipped, at(0, 20))).toEqual([[at(0, 10), "skipped", 1]]);
    expect(today({ ...skipped, recentRuns: ran(at(0, 9, 50)) }, at(0, 20))).toEqual([
      [at(0, 9, 50), "ran", 1],
      [at(0, 10), "skipped", 1],
    ]);
  });

  it("is one of the several its slot stands for", () => {
    const thrice: JobSchedule = { ...window, times: 3 };
    const j = job({ schedule: thrice, skips: at(0, 11), nextFireAt: at(0, 14), recentRuns: [] });
    expect(today(j, at(0, 8))).toEqual([[at(0, 9), "due", 2]]);
  });

  it("is the nearest gap of an interval", () => {
    const every: JobSchedule = { mode: "interval", everySecs: 6 * 3600 };
    const j = job({ schedule: every, skips: at(0, 10), nextFireAt: at(0, 16), recentRuns: [] });
    expect(today(j, at(0, 8)).map(([, state]) => state)).toEqual(["past", "skipped", "due", "due"]);
  });
});
