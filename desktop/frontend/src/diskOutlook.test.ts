import { describe, expect, it } from "vitest";
import type { DiskItem } from "./diskItems";
import { fullWhen, grewMostText, outlookText, parseOutlook } from "./diskOutlook";

const GB = 1e9;
const NOW = new Date(2026, 11, 24, 12).getTime();
const MONDAY = new Date(2026, 11, 21, 9).getTime() / 1000;
const DAY = 86_400;

const item = (id: string, bytes: number, over: Partial<DiskItem> = {}) =>
  ({ id, group: "build", name: id, project: null, bytes, usedAt: null, tick: true, ...over }) as DiskItem;

describe("when the disk is full", () => {
  it("is said as the notice says it", () => {
    expect([0, 2, 13, 14, 18, 30].map(fullWhen)).toEqual([
      "in about a day",
      "in about 2 days",
      "in about 13 days",
      "in about 2 weeks",
      "in about 3 weeks",
      "in about 4 weeks",
    ]);
  });

  it("says only what is known", () => {
    const less = { bytes: 38 * GB, since: MONDAY };
    expect(outlookText({ fullInDays: 14, less }, NOW)).toBe(
      "38 GB less is free than on Monday. At this pace the disk is full in about 2 weeks.",
    );
    expect(outlookText({ fullInDays: null, less: { ...less, since: MONDAY + 2 * DAY } }, NOW)).toBe(
      "38 GB less is free than yesterday.",
    );
    expect(outlookText({ fullInDays: null, less: null }, NOW)).toBe("");
    expect(parseOutlook({})).toEqual({ fullInDays: null, less: null });
    expect(parseOutlook(null)).toBeNull();
  });
});

describe("what grew most", () => {
  const before = (bytes: number, at = MONDAY) => ({ at, bytes });

  it("names the biggest three against one day", () => {
    const items = [
      item("api", 4 * GB, { folder: "target" }),
      item("web", 15 * GB),
      item("docs", 3 * GB),
      item("app", 9 * GB),
      item("old", 8 * GB),
      item("little", 1.5 * GB),
      item("new", 90 * GB),
    ];
    const earlier = {
      api: before(GB),
      web: before(3 * GB),
      docs: before(GB),
      app: before(5 * GB),
      old: before(GB, MONDAY - DAY),
      little: before(GB),
    };
    expect(grewMostText(items, earlier, NOW)).toBe("Grew most since Monday: web (12 GB), app (4 GB) and api · target (3 GB).");
  });

  it("counts what a simulator holds with the simulator", () => {
    const items = [item("simulator/1", 9 * GB), item("previews/1", 3 * GB, { within: "simulator/1" })];
    const earlier = { "simulator/1": before(5 * GB), "previews/1": before(GB) };
    expect(grewMostText(items, earlier, NOW)).toBe("Grew most since Monday: simulator/1 (4 GB).");
    expect(grewMostText(items, {}, NOW)).toBe("");
  });
});
