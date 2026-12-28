import { describe, expect, it } from "vitest";
import { toggleSpared } from "./removalChoice";

const shop = { name: "shop" };
const a = { name: "shop-a", parentName: "shop" };
const b = { name: "shop-b", parentName: "shop" };
const all = [shop, a, b, { name: "blog" }];
const toggled = (spared: string[], project: { name: string; parentName?: string }) =>
  [...toggleSpared(all, new Set(spared), project)].sort();

describe("leaving a project out of a delete of several", () => {
  it("spares the original of a copy that stays", () => {
    expect(toggled([], a)).toEqual(["shop", "shop-a"]);
    expect([...toggleSpared([a, b], new Set(), a)]).toEqual(["shop-a"]);
  });

  it("lets the copies of an original that stays go", () => {
    expect(toggled([], shop)).toEqual(["shop"]);
  });

  it("takes every copy along again with its original", () => {
    expect(toggled(["shop", "shop-a", "shop-b", "blog"], shop)).toEqual(["blog"]);
    expect(toggled(["shop", "shop-a", "shop-b"], a)).toEqual(["shop", "shop-b"]);
  });
});
