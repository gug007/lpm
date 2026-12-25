import { describe, expect, it, vi } from "vitest";
import { cronRunsBetween, nextCronRuns, parseCron } from "./cronExpr";
import { hostClockNote, otherClock } from "./hostClockNote";
import { clockIn, hereTime, LAST_ZONE, zoneLabel, type HostZone } from "./hostZone";
import { clockAt } from "./jobsClock";
import { describeFirstRun, slotsAhead } from "./jobsFirstRun";
import { defaultJobDraft, type JobSchedule } from "./jobsFormat";
import { expandSchedule } from "./jobsOccurrences";
import { validateDraftSchedule } from "./jobsScheduleDraft";

// Before the imports, whose formatters keep the zone they were made in. Four
// hours ahead of UTC all year.
vi.hoisted(() => {
  process.env.TZ = "Asia/Dubai";
});

const UTC: HostZone = { name: "UTC", offset: 0 };
const NEW_YORK: HostZone = { name: "America/New_York", offset: -240 };
const TOKYO: HostZone = { name: "Asia/Tokyo", offset: 540 };
// The clocks go back on Nov 1 2026 and forward on Mar 14 2027, both at 02:00.
const nine: JobSchedule = { mode: "calendar", atMinutes: 540, days: [] };
const cron: JobSchedule = { mode: "cron", cron: "0 9 * * *" };

// "Fri, Dec 25" as this computer's region writes it.
const date = (day: string) =>
  new Date(day).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const saturday = new Date("2026-12-26").toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" });
const iso = (at: number) => new Date(at * 1000).toISOString();
const secs = (text: string) => Date.parse(text) / 1000;
const server = (zone: HostZone) => ({ machine: "build-server", zone });

describe("a schedule on a computer in another time zone", () => {
  it("runs by that computer's clock", () => {
    const now = new Date("2026-12-25T06:00:00Z");
    expect(iso(slotsAhead(nine, now, undefined, UTC)[0].at)).toBe("2026-12-25T09:00:00.000Z");
    expect(iso(slotsAhead(cron, now, undefined, UTC)[0].at)).toBe("2026-12-25T09:00:00.000Z");
    expect(describeFirstRun(nine, "First run", now, undefined, UTC)).toEqual({
      first: `First run ${date("2026-12-25")} around 09:00 (13:00 here)`,
      then: "Then every day",
    });
  });

  it("follows its daylight saving while this computer's clock stays put", () => {
    const now = new Date("2026-10-31T10:00:00Z");
    const runs = slotsAhead(nine, now, undefined, NEW_YORK).slice(0, 3);
    expect(runs.map((r) => iso(r.at))).toEqual([
      "2026-10-31T13:00:00.000Z",
      "2026-11-01T14:00:00.000Z",
      "2026-11-02T14:00:00.000Z",
    ]);
    expect(runs.map((r) => clockIn(r.at, NEW_YORK))).toEqual(["09:00", "09:00", "09:00"]);
    expect(runs.map((r) => hereTime(r.at, undefined, NEW_YORK))).toEqual(["17:00", "18:00", "18:00"]);
  });

  it("reads a skipped and a repeated time as the scheduler does", () => {
    const day = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime();
    expect(iso(clockAt(day(2027, 3, 14), 150, NEW_YORK))).toBe("2027-03-14T07:30:00.000Z");
    expect(iso(clockAt(day(2026, 11, 1), 90, NEW_YORK))).toBe("2026-11-01T05:30:00.000Z");
    expect(iso(clockAt(day(2026, 11, 1), 120, NEW_YORK))).toBe("2026-11-01T07:00:00.000Z");
  });

  it("starts from its date, not this computer's", () => {
    // Dec 26 in Tokyo, still Dec 25 here.
    const now = secs("2026-12-25T15:30:00Z");
    const parsed = parseCron("0 9 26 12 *");
    if (!parsed.ok) throw new Error(parsed.error);
    expect(nextCronRuns(parsed.spec, now, 1, TOKYO).map(iso)).toEqual(["2026-12-26T00:00:00.000Z"]);
    expect(cronRunsBetween(parsed.spec, now, now + 86400, 9, TOKYO).map(iso)).toEqual(["2026-12-26T00:00:00.000Z"]);
    const saturday: JobSchedule = { ...nine, days: ["sat"] };
    expect(expandSchedule(saturday, { from: now, to: now + 86400 }, {}, TOKYO).slots.map((s) => iso(s.at))).toEqual([
      "2026-12-26T00:00:00.000Z",
    ]);
  });

  it("holds an interval to the hours of that clock, and leaves a plain one alone", () => {
    const now = new Date("2026-12-25T06:00:00Z");
    const hours: JobSchedule = { mode: "interval", everySecs: 14400, fromMinutes: 540, untilMinutes: 1020 };
    expect(describeFirstRun(hours, "First run", now, undefined, UTC)?.first).toBe(
      `First run ${date("2026-12-25")} around 09:00 (13:00 here)`,
    );
    const plain: JobSchedule = { mode: "interval", everySecs: 14400 };
    expect(describeFirstRun(plain, "First run", now, undefined, UTC)?.first).toBe(`First run ${date("2026-12-25")} around 14:00`);
    expect(hostClockNote(plain, server(UTC), now)).toBeNull();
  });

  it("says a window and a run on another day here in full", () => {
    const now = new Date("2026-12-25T06:00:00Z");
    const window: JobSchedule = { ...nine, untilMinutes: 1020 };
    expect(describeFirstRun(window, "First run", now, undefined, UTC)?.first).toBe(
      `First run ${date("2026-12-25")} between 09:00 and 17:00 (13:00–21:00 here)`,
    );
    const evening: JobSchedule = { ...nine, atMinutes: 1320 };
    expect(describeFirstRun(evening, "First run", now, undefined, UTC)?.first).toBe(
      `First run ${date("2026-12-25")} around 22:00 (${saturday} 02:00 here)`,
    );
  });

  it("lets a date there pass when it passes there", () => {
    const draft = { ...defaultJobDraft(), dayRule: "once" as const, onceDate: "2026-12-25", time: "09:00" };
    const now = new Date("2026-12-25T07:00:00Z");
    expect(validateDraftSchedule(draft, now)).toBe("That date has already passed.");
    expect(validateDraftSchedule(draft, now, UTC)).toBeNull();
    expect(validateDraftSchedule({ ...draft, time: "15:00" }, now)).toBeNull();
    expect(validateDraftSchedule({ ...draft, time: "15:00" }, now, TOKYO)).toBe("That date has already passed.");
    expect(validateDraftSchedule(draft, now, LAST_ZONE)).toBeNull();
    expect(validateDraftSchedule({ ...draft, onceDate: "2026-12-24" }, now, LAST_ZONE)).toBe(
      "That date has already passed.",
    );
  });
});

describe("hostClockNote", () => {
  const now = new Date("2026-12-25T06:00:00Z");

  it("says whose times they are and what one of them is here", () => {
    expect(hostClockNote(nine, server(UTC), now)).toBe(
      "Times are build-server's (UTC). 09:00 there is 13:00 here.",
    );
    expect(hostClockNote({ ...nine, atMinutes: 60 }, server(NEW_YORK), now)).toBe(
      "Times are build-server's (New York). 01:00 there is 10:00 here.",
    );
    expect(hostClockNote({ ...nine, atMinutes: 1320 }, server(UTC), now)).toBe(
      "Times are build-server's (UTC). 22:00 there is 02:00 here, the next day.",
    );
  });

  it("says nothing while the clocks agree, and from when they won't", () => {
    // On this computer's time all year.
    expect(hostClockNote(nine, server({ name: "Europe/Samara", offset: 240 }), now)).toBeNull();
    expect(hostClockNote(nine, server({ name: "", offset: 240 }), now)).toBeNull();
    expect(hostClockNote(nine, undefined, now)).toBeNull();
    expect(hostClockNote({ mode: "manual" }, server(UTC), now)).toBeNull();
    expect(otherClock("build-server", { name: "Asia/Dubai", offset: 240 })).toBeUndefined();
    expect(otherClock("build-server", null)).toBeUndefined();
  });
});

describe("zoneLabel", () => {
  it("names the place, or how far from UTC it is", () => {
    expect(zoneLabel({ name: "Etc/UTC", offset: 0 })).toBe("UTC");
    expect(zoneLabel({ name: "America/Argentina/Buenos_Aires", offset: -180 })).toBe("Buenos Aires");
    expect(zoneLabel({ offset: 330 })).toBe("UTC+5:30");
    expect(zoneLabel({ name: "", offset: -240 })).toBe("UTC-4");
  });

  it("goes by the offset it was told when the zone isn't one this computer knows", () => {
    expect(clockIn(secs("2026-12-25T09:00:00Z"), { name: "Mars/Olympus", offset: 120 })).toBe("11:00");
  });
});
