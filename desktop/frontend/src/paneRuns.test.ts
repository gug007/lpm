import { describe, expect, it } from "vitest";
import { evenOutSplit, runCells } from "./paneRuns";
import { paneSpot, restorePane } from "./paneSpot";
import { findPane, makePaneLeaf, removePane, setRatioAtPath, splitAtPane, type PaneNode, type SplitDirection } from "./paneTree";

const leaf = (id: string) => makePaneLeaf(id, []);

/** Each pane's share of the whole, as `[width, height]` in percent. */
function shares(node: PaneNode, w = 100, h = 100): Record<string, [number, number]> {
  if (node.kind === "leaf") return { [node.id]: [Math.round(w), Math.round(h)] };
  const { ratio, direction } = node;
  return direction === "row"
    ? { ...shares(node.a, w * ratio, h), ...shares(node.b, w * (1 - ratio), h) }
    : { ...shares(node.a, w, h * ratio), ...shares(node.b, w, h * (1 - ratio)) };
}
const split = (node: PaneNode, at: string, direction: SplitDirection, id: string) => splitAtPane(node, at, direction, leaf(id));

describe("panes split the same way", () => {
  it("share the row equally, whichever one is split", () => {
    const two = split(leaf("a"), "a", "row", "b");
    expect(shares(split(two, "b", "row", "c"))).toEqual({ a: [33, 100], b: [33, 100], c: [33, 100] });
    const four = split(split(two, "a", "row", "c"), "a", "row", "d");
    expect(Object.values(shares(four))).toEqual(Array(4).fill([25, 100]));
  });

  it("count a pane split the other way as one", () => {
    const tree = split(split(split(leaf("a"), "a", "row", "b"), "b", "col", "c"), "a", "row", "d");
    expect(shares(tree)).toEqual({ a: [33, 100], d: [33, 100], b: [33, 50], c: [33, 50] });
    expect(runCells(tree, "row")).toBe(3);
  });

  it("only halve the pane being split once a divider was dragged", () => {
    const dragged = setRatioAtPath(split(leaf("a"), "a", "row", "b"), [], 0.7);
    expect(shares(split(dragged, "a", "row", "c"))).toEqual({ a: [35, 100], c: [35, 100], b: [30, 100] });
  });

  it("stay equal when one of them closes, and when it comes back", () => {
    const three = split(split(leaf("a"), "a", "row", "b"), "b", "row", "c");
    for (const id of ["a", "b", "c"]) {
      const left = removePane(three, id)!;
      expect(Object.values(shares(left))).toEqual([[50, 100], [50, 100]]);
      expect(Object.values(shares(restorePane(left, findPane(three, id)!, paneSpot(three, id))))).toEqual(Array(3).fill([33, 100]));
    }
  });

  it("keep a drag made since when a closed pane comes back", () => {
    const three = split(split(leaf("a"), "a", "row", "b"), "b", "row", "c");
    const left = setRatioAtPath(removePane(three, "c")!, [], 0.8);
    expect(shares(restorePane(left, findPane(three, "c")!, paneSpot(three, "c"))).a).toEqual([80, 100]);
  });

  it("keep what a drag set when another pane closes", () => {
    const three = setRatioAtPath(split(split(leaf("a"), "a", "row", "b"), "b", "row", "c"), [], 0.6);
    expect(shares(removePane(three, "c")!)).toEqual({ a: [60, 100], b: [40, 100] });
  });
});

describe("evenOutSplit", () => {
  const row = split(split(leaf("a"), "a", "row", "b"), "b", "row", "c");
  const dragged = setRatioAtPath(setRatioAtPath(row, [], 0.6), [1], 0.2);

  it("evens the whole row from any of its dividers", () => {
    for (const path of [[], [1]]) expect(Object.values(shares(evenOutSplit(dragged, path)))).toEqual(Array(3).fill([33, 100]));
  });

  it("leaves the columns in it, and a row already even, alone", () => {
    const nested = setRatioAtPath(split(row, "a", "col", "d"), [0], 0.8);
    expect(shares(evenOutSplit(nested, [1])).a).toEqual([33, 80]);
    expect(shares(evenOutSplit(nested, [0])).a).toEqual([33, 50]);
    const even = evenOutSplit(dragged, []);
    expect(evenOutSplit(even, [])).toBe(even);
  });
});
