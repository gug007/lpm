import { describe, expect, it } from "vitest";
import { isoDate } from "./jobsScheduleRules";
import { calendarDays, dayLabel, moveCursor, pickedDay, quickDays, todoDay } from "./todoDay";
import type { Todo } from "./todos";

const FRIDAY = new Date(2026, 11, 11, 15);

describe("quick days", () => {
  it("counts from today", () => {
    expect(quickDays(FRIDAY)).toEqual([
      { label: "Tomorrow", day: "2026-12-12" },
      { label: "Monday", day: "2026-12-14" },
      { label: "In 2 weeks", day: "2026-12-25" },
      { label: "In a month", day: "2027-01-11" },
    ]);
  });

  it("takes next week's Monday on a Monday", () => {
    expect(quickDays(new Date(2026, 11, 14))[1].day).toBe("2026-12-21");
    expect(quickDays(new Date(2026, 11, 13))[1].day).toBe("2026-12-14");
  });

  it("ends on a shorter month's last day", () => {
    expect(quickDays(new Date(2027, 0, 31)).at(-1)?.day).toBe("2027-02-28");
  });
});

describe("the calendar", () => {
  it("shows six weeks from Monday whatever the month's length", () => {
    const ends = (month: Date) => {
      const days = calendarDays(month);
      return [days.length, isoDate(days[0]), isoDate(days[41])];
    };
    expect(ends(FRIDAY)).toEqual([42, "2026-11-30", "2027-01-10"]);
    expect(ends(new Date(2027, 1, 1))).toEqual([42, "2027-02-01", "2027-03-14"]);
    expect(ends(new Date(2027, 4, 1))).toEqual([42, "2027-04-26", "2027-06-06"]);
  });

  it("moves by day, week and month but never before today", () => {
    const at = (key: string, from = FRIDAY) => {
      const to = moveCursor(from, key, FRIDAY);
      return to && isoDate(to);
    };
    expect(at("ArrowRight")).toBe("2026-12-12");
    expect(at("ArrowDown")).toBe("2026-12-18");
    expect(at("PageDown")).toBe("2027-01-11");
    expect(at("ArrowLeft")).toBe("2026-12-11");
    expect(at("PageUp", new Date(2027, 1, 3))).toBe("2027-01-01");
    expect(at("Enter")).toBeNull();
  });
});

describe("a to-do's day", () => {
  const todo = (over: Partial<Todo>) => ({ status: "todo", nextOn: "", cameUp: "", ...over }) as Todo;

  it("shows while it waits, and on the day it came up", () => {
    expect(todoDay(todo({ nextOn: "2026-12-29" }), FRIDAY)?.label).toBe(dayLabel("2026-12-29", FRIDAY));
    expect(todoDay(todo({ cameUp: "2026-12-11" }), FRIDAY)?.label).toBe("Today");
    expect(todoDay(todo({ cameUp: "2026-12-10" }), FRIDAY)).toBeNull();
    expect(todoDay(todo({ status: "done", nextOn: "2026-12-29" }), FRIDAY)).toBeNull();
  });

  it("shows today as picked on the day it came up, until it's put on any day", () => {
    expect(pickedDay(todo({ cameUp: "2026-12-11" }), FRIDAY)).toBe("2026-12-11");
    expect(pickedDay(todo({ cameUp: "2026-12-10" }), FRIDAY)).toBe("");
    expect(pickedDay(todo({ nextOn: "2026-12-29" }), FRIDAY)).toBe("2026-12-29");
  });

  it("names the year only when it's a year or more away", () => {
    expect(dayLabel("2027-12-10", FRIDAY)).not.toContain("2027");
    expect(dayLabel("2027-12-11", FRIDAY)).toContain("2027");
  });
});
