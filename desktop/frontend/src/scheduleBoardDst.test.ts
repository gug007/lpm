import { describe, expect, it, vi } from "vitest";
import { addDays, buildBoard, startOfWeek, weekDays } from "./scheduleBoard";
import type { JobInfo } from "./jobsFormat";

// Before the imports, whose formatters keep the zone they were made in. Cairo's
// clocks go from 23:59 to 01:00 as Friday 30 April 2027 begins.
vi.hoisted(() => {
  process.env.TZ = "Africa/Cairo";
});

const job: JobInfo = {
  id: "early",
  valid: true,
  enabled: true,
  schedule: { mode: "calendar", atMinutes: 30, days: [] },
};

describe("a week whose Friday has no midnight", () => {
  it("starts on Monday at midnight whichever day it is asked on", () => {
    for (const day of [28, 30, 31, 32]) {
      const start = startOfWeek(new Date(2027, 3, day, 12));
      expect([start.getDate(), start.getHours()]).toEqual([26, 0]);
    }
  });

  it("begins the days after it at midnight", () => {
    const days = weekDays(startOfWeek(new Date(2027, 3, 28)), 0);
    expect(days.map((d) => d.date.getHours())).toEqual([0, 0, 0, 0, 1, 0, 0]);
    expect(addDays(new Date(2027, 3, 30), 1).getHours()).toBe(0);
  });

  it("puts a run just after midnight on its own day", () => {
    for (const day of [28, 30]) {
      const noon = new Date(2027, 3, day, 12);
      const board = buildBoard({
        jobs: [job],
        weekStart: startOfWeek(noon),
        now: noon.getTime() / 1000,
        keyOf: (j) => j.id,
      });
      const row = board.rows[0];
      expect(row.kind === "band" && row.cells.map((cell) => cell.items.length)).toEqual([
        1, 1, 1, 1, 1, 1, 1,
      ]);
    }
  });
});
