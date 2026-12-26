import { describe, expect, it } from "vitest";
import { autoKinds, wouldClean } from "./autoCleanupItems";
import type { DiskGroupId } from "./diskGroups";
import type { DiskItem } from "./diskItems";
import { NO_PICKS, type DiskPicks } from "./diskPicks";

const now = 1_800_000_000_000;

describe("what goes by itself", () => {
  const item = (id: string, group: DiskGroupId, days: number | null, over: Partial<DiskItem> = {}): DiskItem => ({
    id,
    group,
    name: id,
    project: null,
    bytes: 1e9,
    usedAt: days === null ? null : now / 1000 - days * 86_400,
    tick: ["build", "runs", "caches"].includes(group),
    ...over,
  });
  const items = [
    item("build/old", "build", 4),
    item("build/new", "build", 2),
    item("build/off", "build", 9),
    item("build/today", "build", 9, { tick: false }),
    item("cache/npm", "caches", 9, { bytes: 2e9 }),
    item("run/unknown", "runs", null),
    item("packages/old", "packages", 9),
    item("simulator/1", "simulators", 40),
    item("simulator/2", "recent", 10),
    item("simulator/3", "simulators", 50, { busy: "Open now" }),
    item("docker", "docker", null),
    item("copy/web-2", "copies", null),
  ];
  const at = now / 1000;
  const picks: DiskPicks = {
    groups: { packages: true, docker: true },
    items: {
      "build/off": { group: "build", on: false, at },
      "simulator/1": { group: "simulators", on: true, at },
      "simulator/2": { group: "recent", on: true, at },
      "simulator/3": { group: "simulators", on: true, at },
    },
  };
  const goes = (chosen: DiskPicks, unusedDays: number, forGood?: boolean) =>
    wouldClean(items, chosen, { unusedDays, forGood }, now).map((i) => i.id);
  const words = (chosen: DiskPicks) => {
    const { goes, forGood, byHand } = autoKinds(items, chosen);
    return [goes, forGood, byHand].map((kinds) => kinds.map((g) => g.id));
  };

  it("follows lpm's own choice until someone ticks something", () => {
    expect(goes(NO_PICKS, 3)).toEqual(["cache/npm", "build/old", "build/off"]);
    expect(goes(NO_PICKS, 30, true)).toEqual([]);
    expect(words(NO_PICKS)).toEqual([["build", "runs", "caches"], [], []]);
  });

  it("follows the ticks, and what can't be restored only with a yes to that", () => {
    expect(goes(picks, 3)).toEqual(["cache/npm", "build/old", "packages/old"]);
    expect(goes(picks, 3, true)).toEqual(["cache/npm", "build/old", "packages/old", "simulator/1"]);
    expect(words(picks)).toEqual([["build", "runs", "caches", "packages"], ["simulators"], ["docker", "recent"]]);
  });

  it("counts the pictures of a simulator that goes once", () => {
    const withPictures = [...items, item("previews/1", "previews", 40, { within: "simulator/1" })];
    const chosen = { ...picks, groups: { ...picks.groups, previews: true } };
    const ids = (forGood: boolean) => wouldClean(withPictures, chosen, { unusedDays: 30, forGood }, now).map((i) => i.id);
    expect(ids(false)).toEqual(["previews/1"]);
    expect(ids(true)).toEqual(["simulator/1"]);
  });

  it("names a kind that is off no more, and one ticked in a project that is in use", () => {
    const chosen: DiskPicks = {
      groups: { build: false, runs: false, caches: false },
      items: { "packages/busy": { group: "packages", on: true, at } },
    };
    expect(words(chosen)).toEqual([["packages"], [], []]);
    expect(goes(chosen, 3)).toEqual([]);
  });
});
