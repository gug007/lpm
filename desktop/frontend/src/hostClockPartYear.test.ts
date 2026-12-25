import { expect, it, vi } from "vitest";
import { hostClockNote } from "./hostClockNote";

// On the same clock as Phoenix only while daylight saving is on.
vi.hoisted(() => {
  process.env.TZ = "America/Los_Angeles";
});

// "Fri, Dec 25" as this computer's region writes it.
const date = (day: string) =>
  new Date(day).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

it("says from when two clocks that agree today no longer will", () => {
  const phoenix = { machine: "studio", zone: { name: "America/Phoenix", offset: -420 } };
  const nine = { mode: "calendar" as const, atMinutes: 540, days: [] };
  expect(hostClockNote(nine, phoenix, new Date("2026-10-20T12:00:00Z"))).toBe(
    `Times are studio's (Phoenix). From ${date("2026-11-01")}, 09:00 there is 08:00 here.`,
  );
  expect(hostClockNote(nine, phoenix, new Date("2026-12-20T12:00:00Z"))).toBe(
    "Times are studio's (Phoenix). 09:00 there is 08:00 here.",
  );
});
