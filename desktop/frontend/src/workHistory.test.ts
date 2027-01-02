import { describe, expect, it } from "vitest";
import { MACHINE } from "./machineWords";
import { NO_HISTORY, savedTime, type Period } from "./workHistory";
import type { SharingComputer } from "./workSharing";

const computer = (id: string, name = id): SharingComputer => ({
  id,
  name,
  on: true,
  state: "ready",
  platform: "macos",
  running: [],
  always: false,
  canUse: false,
  wake: "",
});
const LIST = [computer("here", MACHINE.ThisMachine), computer("studio")];
const min = 60_000;
const saved = (worked: Record<string, number>, tookMs: number, commands = 24, period: Period = "today") => {
  const computers = Object.entries(worked).map(([id, workMs]) => ({ id, workMs }));
  return savedTime({ commands, computers, tookMs, done: [] }, period, LIST);
};

describe("savedTime", () => {
  it("is what the computers worked beyond the time it took, and adds up as shown", () => {
    const today = saved({ studio: 37.6 * min, here: 54.4 * min }, 54.4 * min);
    expect(today.label).toBe("38 min saved today");
    expect(today.detail).toBe("24 commands, 1 h 32 min of work in 54 min");
    expect(today.shares.map((s) => [s.name, s.time])).toEqual([
      [MACHINE.ThisMachine, "54 min"],
      ["studio", "38 min"],
    ]);
  });

  it("names the period it is for", () => {
    const both = { here: 90 * min, studio: 90 * min };
    expect(saved(both, 120 * min, 131, "week").label).toBe("1 h saved this week");
    expect(saved(both, 180 * min, 486, "month").label).toBe("No time saved yet this month");
  });

  it("says since when for all time, which begins with what is known of it", () => {
    const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const shown = (d: Date, year?: "numeric") => d.toLocaleDateString(undefined, { month: "short", day: "numeric", year });
    const all = (since?: string, commands = 9) =>
      savedTime(
        { commands, computers: [{ id: "here", workMs: 90 * min }, { id: "studio", workMs: 90 * min }], tookMs: 120 * min, done: [], since },
        "all",
        LIST,
      );
    const thisYear = new Date(new Date().getFullYear(), 0, 1);
    const earlier = new Date(new Date().getFullYear() - 1, 11, 25);
    expect(all(day(thisYear)).label).toBe(`1 h saved since ${shown(thisYear)}`);
    expect(all(day(earlier)).label).toBe(`1 h saved since ${shown(earlier, "numeric")}`);
    const nothing = savedTime(NO_HISTORY, "all", LIST);
    expect([nothing.label, nothing.detail]).toEqual(["No time saved yet", "No command finished yet"]);
  });

  it("says so when it is none", () => {
    const alone = saved({ here: 10 * min }, 10 * min, 1);
    expect([alone.some, alone.label]).toEqual([false, "No time saved yet today"]);
    expect(alone.detail).toBe("1 command, 10 min of work");
    const short = saved({ here: 25_000, studio: 20_000 }, 25_000, 2);
    expect([short.some, short.detail]).toEqual([false, "2 commands, under 1 min of work"]);
    expect(short.shares[0].time).toBe("under 1 min");
    const nothing = savedTime(NO_HISTORY, "week", LIST);
    expect([nothing.label, nothing.detail]).toEqual(["No time saved yet this week", "No command finished this week"]);
  });

  it("keeps a computer's color, and lists one that is gone last", () => {
    const [first, studio, gone] = saved({ gone: min, studio: min, here: min }, min).shares;
    expect([first.name, studio.name, gone.name]).toEqual([MACHINE.ThisMachine, "studio", MACHINE.AnotherMachine]);
    expect(saved({ studio: min }, min).shares[0].color).toBe(studio.color);
    expect(new Set([first.color, studio.color, gone.color]).size).toBe(3);
  });
});
