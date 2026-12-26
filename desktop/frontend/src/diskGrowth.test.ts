import { expect, it } from "vitest";
import { growthText, sizesOf } from "./diskGrowth";
import type { DiskItem } from "./diskItems";

const GB = 1e9;
const NOW = new Date(2026, 11, 24, 12).getTime();
const MONDAY = new Date(2026, 11, 21, 9).getTime() / 1000;
const SUNDAY = MONDAY - 86_400;

const item = (id: string, bytes: number, over: Partial<DiskItem> = {}) =>
  ({ id, group: "build", name: id, project: null, bytes, usedAt: null, tick: true, ...over }) as DiskItem;

it("says how much more it is than on the day it was last checked", () => {
  const earlier = { "build/web": { at: MONDAY, bytes: 3 * GB } };
  expect(growthText([item("build/web", 15 * GB)], earlier, NOW)).toBe("12 GB more than Monday");
});

it("says nothing of a little, of what shrank, or of what is new", () => {
  const earlier = { a: { at: MONDAY, bytes: 5 * GB }, b: { at: MONDAY, bytes: 5 * GB } };
  expect(growthText([item("a", 5.9 * GB)], earlier, NOW)).toBe("");
  expect(growthText([item("b", 1 * GB)], earlier, NOW)).toBe("");
  expect(growthText([item("new", 50 * GB)], earlier, NOW)).toBe("");
});

it("adds up a group against one day, the latest", () => {
  const earlier = { a: { at: MONDAY, bytes: GB }, b: { at: MONDAY, bytes: 4 * GB }, c: { at: SUNDAY, bytes: GB } };
  const items = [item("a", 4 * GB), item("b", 3 * GB), item("c", 90 * GB)];
  expect(growthText(items, earlier, NOW)).toBe("2 GB more than Monday");
});

it("counts what a folder's old builds grew by once", () => {
  const earlier = { web: { at: MONDAY, bytes: GB }, old: { at: MONDAY, bytes: GB } };
  const items = [item("web", 6 * GB), item("old", 4 * GB, { within: "web" })];
  expect(growthText(items, earlier, NOW)).toBe("5 GB more than Monday");
});

it("knows a copy by its name on its own computer", () => {
  const copy = item("copy/web-2@peer", 2, { group: "copies", project: "web-2" });
  expect(sizesOf([copy, item("build/web", 1)])).toEqual({ "copy/web-2": 2, "build/web": 1 });
});
