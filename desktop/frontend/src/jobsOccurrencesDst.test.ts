import { describe, expect, it, vi } from "vitest";
import type { JobSchedule } from "./jobsFormat";
import { describeFirstRun } from "./jobsFirstRun";
import { expandSchedule } from "./jobsOccurrences";

// Before the imports, whose formatters keep the zone they were made in.
vi.hoisted(() => {
  process.env.TZ = "America/New_York";
});

const secs = (d: Date) => d.getTime() / 1000;
// The clocks go back on Nov 1 2026 and forward on Mar 14 2027, both at 02:00.
const NOV_1 = { from: secs(new Date(2026, 10, 1)), to: secs(new Date(2026, 10, 2)) - 1 };
const MAR_14 = { from: secs(new Date(2027, 2, 14)), to: secs(new Date(2027, 2, 15)) - 1 };

const nine: JobSchedule = { mode: "calendar", atMinutes: 540, days: [] };

const iso = (at: number) => new Date(at * 1000).toISOString();
const runs = (schedule: JobSchedule, day: { from: number; to: number }) =>
  expandSchedule(schedule, day).slots.map((s) => iso(s.at));

describe("expandSchedule on a day the clocks change", () => {
  it("keeps a set time at what the clock says", () => {
    expect(runs(nine, NOV_1)).toEqual(["2026-11-01T14:00:00.000Z"]);
    expect(runs(nine, MAR_14)).toEqual(["2027-03-14T13:00:00.000Z"]);
  });

  it("keeps a late run on its own day", () => {
    const late: JobSchedule = { mode: "calendar", atMinutes: 1410, days: ["sun"] };
    expect(runs(late, MAR_14)).toEqual(["2027-03-15T03:30:00.000Z"]);
  });

  it("keeps both ends of a window", () => {
    const window: JobSchedule = { mode: "calendar", atMinutes: 540, untilMinutes: 1020, days: [] };
    const [slot] = expandSchedule(window, NOV_1).slots;
    expect([iso(slot.at), iso(slot.untilAt!)]).toEqual(["2026-11-01T14:00:00.000Z", "2026-11-01T22:00:00.000Z"]);
  });

  it("slides a skipped time an hour later, once", () => {
    const skipped: JobSchedule = { mode: "calendar", atMinutes: 150, alsoAtMinutes: [210], days: [] };
    expect(runs(skipped, MAR_14)).toEqual(["2027-03-14T07:30:00.000Z"]);
  });

  it("keeps runs in order when a skipped time slides past another", () => {
    const passed: JobSchedule = { mode: "calendar", atMinutes: 150, alsoAtMinutes: [180], days: [] };
    expect(runs(passed, MAR_14)).toEqual(["2027-03-14T07:00:00.000Z", "2027-03-14T07:30:00.000Z"]);
  });

  it("counts a cron line's skipped and set times once", () => {
    const cron: JobSchedule = { mode: "cron", cron: "0,30 2,3 * * *" };
    expect(runs(cron, MAR_14)).toEqual(["2027-03-14T07:00:00.000Z", "2027-03-14T07:30:00.000Z"]);
  });

  it("opens and closes an interval's hours by the clock", () => {
    const limited: JobSchedule = {
      mode: "interval",
      everySecs: 4 * 3600,
      fromMinutes: 540,
      untilMinutes: 1020,
      days: [],
    };
    expect(runs(limited, NOV_1)).toEqual([
      "2026-11-01T14:00:00.000Z",
      "2026-11-01T18:00:00.000Z",
      "2026-11-01T22:00:00.000Z",
    ]);
  });
});

describe("describeFirstRun on a day the clocks change", () => {
  it("names the time the schedule was set to", () => {
    expect(describeFirstRun(nine, undefined, new Date(2026, 10, 1, 7))?.first).toMatch(/around 09:00$/);
  });
});
