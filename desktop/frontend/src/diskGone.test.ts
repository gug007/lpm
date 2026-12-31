import { expect, it } from "vitest";
import { goneList } from "./diskGone";
import { groupRows, type DiskItem } from "./diskItems";

const DAY = 86_400;
const NOW = Date.now();
const item = (id: string, group: DiskItem["group"], bytes: number, more: Partial<DiskItem> = {}): DiskItem => ({
  id, group, name: id, project: null, bytes, usedAt: null, tick: true, ...more,
});

it("names all that holds work of its own, before what is only big", () => {
  const simulators = Array.from({ length: 6 }, (_, i) => item(`simulator/${i}`, "simulators", 100 - i));
  const copies = [
    item("idle/a", "idle", 3, { project: "a", note: "3 commits not pushed", onlyHere: true }),
    item("idle/b", "idle", 2, { project: "b", note: null, onlyHere: false }),
  ];
  const { rows, more } = goneList(groupRows([...simulators, ...copies], { groups: {}, items: {} }), false);
  expect(rows[0]).toMatchObject({ id: "idle/a", about: "Only in it: 3 commits not pushed" });
  expect(rows).toHaveLength(5);
  expect(more).toEqual({ count: 3, bytes: 96 + 95 + 2 });
});

it("lists a copy nobody uses with what is left to save, and never as one that lpm ticks", async () => {
  const { itemNote } = await import("./diskItems");
  const copy = item("idle/a", "idle", 3, { project: "a", usedAt: NOW / 1000 - 40 * DAY, tick: false });
  expect(itemNote(copy, NOW)).toBe("Used 5 weeks ago · nothing left to save");
  expect(itemNote({ ...copy, note: "1 stash" }, NOW)).toBe("Used 5 weeks ago · 1 stash");
  const build = item("build/a/target", "build", 1, { project: "a" });
  const [first] = groupRows([copy, build], { groups: {}, items: {} });
  expect(first!.id).toBe("build");
  const picked = { groups: {}, items: { "idle/a": { group: "idle" as const, on: true, at: NOW } } };
  const [group, ...others] = groupRows([copy, build], picked);
  expect(others).toEqual([]);
  expect(group).toMatchObject({ id: "idle", single: true, safe: false, byHand: true, chosen: 3 });
});
