import { describe, expect, it, vi } from "vitest";
import { periodWithUsage } from "./statsPeriods";
import { tokens } from "./statsFixtures";

const reading = (used: Record<number, number>, before: Record<number, number> = {}) =>
  vi.fn((days: number) =>
    Promise.resolve({
      totals: tokens(used[days] ?? 0),
      previous:
        days in before ? { sessions: 1, totals: tokens(before[days]), projects: [] } : undefined,
    }),
  );

describe("periodWithUsage", () => {
  it("finds the shortest longer period with usage", async () => {
    expect(await periodWithUsage(1, undefined, reading({ 7: 10, 30: 20, 0: 30 }))).toBe(7);
    expect(await periodWithUsage(1, undefined, reading({ 0: 30 }))).toBe(0);
    expect(await periodWithUsage(7, 0, reading({ 30: 20, 0: 30 }))).toBe(30);
  });

  it("reads nothing when the period before is known to have some", async () => {
    const read = reading({});
    expect(await periodWithUsage(7, 5, read)).toBe(30);
    expect(await periodWithUsage(30, 5, read)).toBe(0);
    expect(read).not.toHaveBeenCalled();
  });

  it("skips a read the last one already answered", async () => {
    const read = reading({}, { 7: 5 });
    expect(await periodWithUsage(1, undefined, read)).toBe(30);
    expect(read.mock.calls).toEqual([[7]]);
  });

  it("is null when the whole history is empty", async () => {
    expect(await periodWithUsage(1, undefined, reading({}))).toBeNull();
    expect(await periodWithUsage(0, undefined, reading({}))).toBeNull();
  });
});
