import { describe, expect, it } from "vitest";
import type { DiskItem } from "./diskItems";
import { applyPick, changeOf, hasPicks, isTicked, NO_PICKS, readPicks, type DiskPicks } from "./diskPicks";

const item = (id: string, over: Partial<DiskItem> = {}): DiskItem => ({
  id,
  group: "build",
  name: id,
  project: null,
  bytes: 1,
  usedAt: null,
  tick: true,
  ...over,
});
const NOW = 1_800_000_000_000;

function choose(picks: DiskPicks, items: DiskItem[], on: boolean, whole = false): DiskPicks {
  return applyPick(picks, changeOf(items[0]!.group, items, on, picks, whole), NOW);
}

describe("what is ticked", () => {
  const web = item("build/web");
  const api = item("build/api", { tick: false });
  const packages = item("packages/web", { group: "packages", tick: false });

  it("remembers nothing once it is as lpm would have it", () => {
    let picks = choose(NO_PICKS, [web], false);
    expect(isTicked(web, picks)).toBe(false);
    expect(hasPicks(picks)).toBe(true);
    picks = choose(picks, [web], true);
    expect(picks).toEqual(NO_PICKS);
  });

  it("holds a tick for all of a project's builds, made before each had its own", () => {
    const pick = { group: "build" as const, on: false, at: 1 };
    const old: DiskPicks = { groups: {}, items: { "build/web": pick } };
    const [core, next, other] = ["build/web/core/target", "build/web/.next", "build/web-2/.next"].map((id) => item(id));
    expect([core, next, other].map((i) => isTicked(i!, old))).toEqual([false, false, true]);
    const picks = choose(old, [core!], true);
    expect([core, next].map((i) => isTicked(i!, picks))).toEqual([true, false]);
    expect(choose(picks, [core!], false)).toEqual(old);
  });

  it("holds for what turns up later in a group that was ticked as a whole", () => {
    let picks = choose(NO_PICKS, [packages], true, true);
    expect(isTicked(item("packages/new", { group: "packages", tick: false }), picks)).toBe(true);
    picks = choose(picks, [packages], false);
    expect(isTicked(packages, picks)).toBe(false);
    expect(choose(picks, [packages], true)).toEqual({ groups: { packages: true }, items: {} });
    expect(choose(picks, [packages], false, true)).toEqual(NO_PICKS);
  });

  it("takes all of a group when only some of it was lpm's choice", () => {
    const picks = choose(NO_PICKS, [web, api], true, true);
    expect(picks.groups).toEqual({ build: true });
    expect(isTicked(api, picks)).toBe(true);
  });

  it("ticks what can't be restored one by one, until it is used again", () => {
    const old = item("simulator/1", { group: "simulators", tick: false, usedAt: NOW / 1000 - 60 });
    const picks = choose(NO_PICKS, [old], true, true);
    expect(picks.groups).toEqual({});
    expect(isTicked(old, picks)).toBe(true);
    expect(isTicked({ ...old, id: "simulator/2" }, picks)).toBe(false);
    expect(isTicked({ ...old, group: "recent", usedAt: NOW / 1000 + 60 }, picks)).toBe(false);
  });

  it("names a copy as its own computer does", () => {
    const copy = item("copy/web-2@aaaaaaaa", { group: "copies", project: "web-2", tick: false });
    const picks = choose(NO_PICKS, [copy], true);
    expect(Object.keys(picks.items)).toEqual(["copy/web-2"]);
    expect(isTicked(copy, picks)).toBe(true);
  });

  it("reads an empty answer as nothing", () => {
    expect(readPicks(null)).toEqual(NO_PICKS);
  });
});
