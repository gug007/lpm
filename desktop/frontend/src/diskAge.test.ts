import { describe, expect, it } from "vitest";
import { afterCleaning, cleaningPlan, groupRows, onlyRow, undecidedBytes, type DiskItem } from "./diskItems";
import type { DiskPicks } from "./diskPicks";

const docker: DiskItem = {
  id: "docker",
  group: "docker",
  name: "Docker build cache",
  project: null,
  bytes: 97,
  usedAt: null,
  tick: false,
  aged: [
    { days: 1, bytes: 83 },
    { days: 3, bytes: 76 },
    { days: 30, bytes: 0 },
  ],
};
const picks = (ages?: Record<string, number>): DiskPicks => ({ groups: { docker: true }, items: {}, ...(ages && { ages }) });
const rows = (item: DiskItem, chosen: DiskPicks) => groupRows([item], chosen);

describe("cleaning only the old part", () => {
  it("starts on three days, and the group and the plan follow", () => {
    const [group] = rows(docker, picks({}));
    expect(group).toMatchObject({ bytes: 97, chosen: 76, state: "some" });
    expect(cleaningPlan([group])).toMatchObject([{ id: "docker", bytes: 76, days: 3 }]);
    expect(undecidedBytes([group])).toBe(21);
    expect(onlyRow(docker, picks({ docker: 1 }))).toMatchObject([{ bytes: 83, items: [{ going: { days: 1 } }] }]);
  });

  it("takes all of it when that's chosen, or the age or the choice can't be told", () => {
    for (const [group] of [rows(docker, picks({ docker: 0 })), rows({ ...docker, aged: [] }, picks({})), rows(docker, picks())]) {
      expect(group).toMatchObject({ chosen: 97, state: "all" });
      expect(cleaningPlan([group])[0].days).toBeUndefined();
    }
  });

  it("cleans nothing when nothing is that old", () => {
    expect(cleaningPlan(rows(docker, picks({ docker: 30 })))).toEqual([]);
  });

  it("keeps the rest on the list afterwards", () => {
    const done = { docker: { freed: 76, problem: null, isPart: true } };
    expect(afterCleaning([docker], done)).toMatchObject([
      { bytes: 21, aged: [{ days: 1, bytes: 7 }, { days: 3, bytes: 0 }, { days: 30, bytes: 0 }] },
    ]);
    expect(afterCleaning([{ ...docker, bytes: 76 }], done)).toEqual([]);
  });
});
