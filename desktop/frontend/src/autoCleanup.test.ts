import { describe, expect, it } from "vitest";
import { dayName, DEFAULT_AUTO_CLEANUP, nextCleanupText, normalizeAutoCleanup } from "./autoCleanup";

const now = new Date(2026, 11, 23, 15).getTime();
const at = (day: number, hour = 9) => new Date(2026, 11, day, hour).getTime() / 1000;

describe("automatic cleanup", () => {
  it("is off, and falls back to what is offered", () => {
    expect(normalizeAutoCleanup(undefined)).toEqual(DEFAULT_AUTO_CLEANUP);
    expect(normalizeAutoCleanup({ on: 1, every: "hour", unusedDays: 0, belowGb: 9000 })).toEqual(DEFAULT_AUTO_CLEANUP);
    const chosen = { on: true, every: "day", unusedDays: 7, belowGb: 0 };
    expect(normalizeAutoCleanup(chosen)).toEqual(chosen);
    expect(normalizeAutoCleanup({ ...chosen, forGood: true })).toEqual({ ...chosen, forGood: true });
    expect(Object.keys(normalizeAutoCleanup({ ...chosen, forGood: false }))).not.toContain("forGood");
  });

  it("names days as people do", () => {
    expect([at(23), at(24), at(22), at(28), at(30), at(32)].map((day) => dayName(day, now))).toEqual([
      "today",
      "tomorrow",
      "yesterday",
      "Monday",
      "December 30",
      "January 1",
    ]);
  });

  it("says when the next one comes", () => {
    const text = (next: number | null, last: Parameters<typeof nextCleanupText>[0]["last"] = null) =>
      nextCleanupText({ next, last }, now, "your Mac");
    expect(text(null)).toBe("");
    expect(text(at(28))).toBe("Next cleanup: Monday, once your Mac is idle and plugged in.");
    expect(text(at(23, 14))).toBe("Next cleanup: as soon as your Mac is idle and plugged in.");
    expect(text(at(28), { started: at(22), finished: null, cleaned: [] })).toMatch(/as soon as/);
  });
});
