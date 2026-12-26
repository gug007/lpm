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
    tick: ["build", "runs", "caches", "previews"].includes(group),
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
    wouldClean(items, chosen, { unusedDays, belowGb: 0, forGood }, now, null).map((i) => i.id);
  const words = (chosen: DiskPicks, found = items) => {
    const { goes, forGood, byHand } = autoKinds(found, chosen);
    return [goes, forGood, byHand].map((kinds) => kinds.map((g) => g.id));
  };

  it("follows lpm's own choice until someone ticks something", () => {
    expect(goes(NO_PICKS, 3)).toEqual(["cache/npm", "build/old", "build/off"]);
    expect(goes(NO_PICKS, 30, true)).toEqual([]);
    expect(words(NO_PICKS)).toEqual([["build", "runs", "caches"], [], []]);
  });

  it("leaves builds outside your projects to you, whatever is allowed", () => {
    const stray = item("stray/1", "strays", 40, { tick: true });
    const allowed = { unusedDays: 3, belowGb: 0, forGood: true };
    expect(wouldClean([stray], NO_PICKS, allowed, now, null)).toEqual([]);
    expect(words(NO_PICKS, [stray])).toEqual([["build", "runs", "caches"], [], ["strays"]]);
  });

  it("follows the ticks, and what can't be restored only with a yes to that", () => {
    expect(goes(picks, 3)).toEqual(["cache/npm", "build/old", "packages/old"]);
    expect(goes(picks, 3, true)).toEqual(["cache/npm", "build/old", "packages/old", "simulator/1"]);
    expect(words(picks)).toEqual([["build", "runs", "caches", "packages"], ["simulators"], ["docker", "recent"]]);
  });

  it("counts the pictures of a simulator that goes once", () => {
    const withPictures = [...items, item("previews/1", "previews", 40, { within: "simulator/1" })];
    const ids = (forGood: boolean) => wouldClean(withPictures, picks, { unusedDays: 30, belowGb: 0, forGood }, now, null).map((i) => i.id);
    expect(ids(false)).toEqual(["previews/1"]);
    expect(ids(true)).toEqual(["simulator/1"]);
  });

  it("takes a cache used today about once a month, and sooner when space is low", () => {
    const cache = (emptied: number | null | undefined) =>
      item("cache/npm", "caches", 0, { emptiedAt: emptied == null ? emptied : at - emptied * 86_400 });
    const goes = (emptied: number | null | undefined, free: number | null) =>
      wouldClean([cache(emptied)], NO_PICKS, { unusedDays: 3, belowGb: 100 }, now, free).length === 1;
    expect(goes(null, 500e9)).toBe(true);
    expect(goes(28, 500e9)).toBe(true);
    expect(goes(21, 500e9)).toBe(false);
    expect(goes(4, 40e9)).toBe(true);
    expect(goes(2, 40e9)).toBe(false);
    expect(goes(4, null)).toBe(false);
    // An older lpm there goes by when it was last used.
    expect(goes(undefined, 40e9)).toBe(false);
  });

  it("takes only the part of Docker's cache that is old enough, once Docker says", () => {
    const docker = item("docker", "docker", 0, {
      bytes: 9e9,
      aged: [
        { days: 3, bytes: 5e9 },
        { days: 7, bytes: 5e5 },
      ],
    });
    const took = (unusedDays: number) =>
      wouldClean([docker], picks, { unusedDays, belowGb: 0 }, now, null).map((i) => i.bytes);
    expect(took(3)).toEqual([5e9]);
    expect(took(7)).toEqual([]);
    expect(took(0)).toEqual([9e9]);
    expect(words(picks, [docker])[0]).toContain("docker");
    const silent = { ...docker, aged: [] };
    expect(wouldClean([silent], picks, { unusedDays: 3, belowGb: 0 }, now, null)).toEqual([]);
    expect(words(picks, [silent])[2]).toContain("docker");
  });

  it("takes only the replaced builds of a folder that is used every day", () => {
    const target = item("build/web/target", "build", 0, { tick: false, bytes: 14e9 });
    const old = item("build/web/target/old-builds", "build", null, {
      bytes: 4e9,
      within: target.id,
      aged: [
        { days: 3, bytes: 3e9 },
        { days: 7, bytes: 0 },
      ],
    });
    const took = (usedDays: number, unusedDays: number) =>
      wouldClean([{ ...target, usedAt: at - usedDays * 86_400, tick: usedDays > 1 }, old], NO_PICKS, { unusedDays, belowGb: 0 }, now, null).map((i) => i.bytes);
    expect(took(0, 3)).toEqual([3e9]);
    expect(took(0, 7)).toEqual([]);
    expect(took(4, 3)).toEqual([14e9]);
  });

  it("never takes work that is nowhere else", () => {
    const folder = (over: Partial<DiskItem>) => [item("folder/1", "folders", 90, over)];
    const ticked: DiskPicks = { groups: {}, items: { "folder/1": { group: "folders", on: true, at } } };
    const took = (over: Partial<DiskItem>) =>
      wouldClean(folder(over), ticked, { unusedDays: 3, belowGb: 0, forGood: true }, now, null).length;
    expect(took({})).toBe(1);
    expect(took({ onlyHere: true })).toBe(0);
    expect(words(ticked, folder({}))[1]).toEqual(["folders"]);
    expect(words(ticked, folder({ onlyHere: true }))[1]).toEqual([]);
  });

  it("names simulator pictures only on a computer that has some", () => {
    const pictures = item("previews/1", "previews", 0, { tick: false });
    expect(words(NO_PICKS, [...items, pictures])[0]).toEqual(["build", "runs", "caches", "previews"]);
    expect(words({ ...NO_PICKS, groups: { previews: false } }, [...items, pictures])[0]).toEqual(["build", "runs", "caches"]);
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
