// @vitest-environment happy-dom
import { beforeEach, expect, it } from "vitest";
import { DEFAULT_AUTO_CLEANUP } from "./autoCleanup";
import { agreeAlways, forgetAlways, newlyAutomatic } from "./diskAlways";
import type { DiskGroupId } from "./diskGroups";
import { groupRows, type DiskItem } from "./diskItems";
import type { DiskPicks } from "./diskPicks";

const item = (group: DiskGroupId): DiskItem => ({ id: `${group}/1`, group, name: group, project: null, bytes: 1e9, usedAt: 1, tick: false });
const items = (["build", "packages", "versions", "simulators", "folders", "strays"] as const).map(item);
const picks: DiskPicks = { groups: { build: true, packages: true }, items: { "simulators/1": { group: "simulators", on: true, at: 9 }, "folders/1": { group: "folders", on: true, at: 9 }, "strays/1": { group: "strays", on: true, at: 9 } } };
const on = { ...DEFAULT_AUTO_CLEANUP, on: true };
const asked = (over: Partial<Parameters<typeof newlyAutomatic>[1]> = {}, machine = "") =>
  newlyAutomatic(machine, { items, picks, settings: on, past: [], ...over }, groupRows(items, picks)).map((g) => g.id);

beforeEach(() => window.localStorage.clear());

it("names what an automatic cleanup would go on taking from under You decide", () => {
  expect(asked()).toEqual(["packages"]);
  expect(asked({ settings: { ...on, forGood: true } })).toEqual(["packages", "folders"]);
  expect(asked({ settings: DEFAULT_AUTO_CLEANUP })).toEqual([]);
  expect(asked({ settings: null })).toEqual([]);
});

it("doesn't ask again about what someone agreed to, or lpm cleaned by itself", () => {
  const cleaned = [{ group: "packages" as const, name: "web", freed: 1 }];
  expect(asked({ past: [{ at: 1, by: "you", cleaned }] })).toEqual(["packages"]);
  expect(asked({ past: [{ at: 1, by: "lpm", cleaned }] })).toEqual([]);
  agreeAlways("", ["packages"]);
  expect(asked()).toEqual([]);
  expect(asked({}, "aaaaaaaa")).toEqual(["packages"]);
  forgetAlways("", "packages");
  expect(asked()).toEqual(["packages"]);
});
