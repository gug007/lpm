import { describe, expect, it } from "vitest";
import { anchoredTop, captureRowsAnchor } from "./rowsAnchor";
import { StackLayout } from "./stackLayout";

function stack(paths: string[], height = 100) {
  const layout = new StackLayout(height);
  layout.setRows(paths);
  return layout;
}

describe("the rows anchor", () => {
  it("keeps the reading position when a row arrives above it", () => {
    const before = stack(["a", "b", "c"]);
    const anchor = captureRowsAnchor(before, ["a", "b", "c"], 130);
    expect(anchor).toEqual({ paths: ["a", "b", "c"], index: 1, offset: 30 });
    expect(anchoredTop(stack(["new", "a", "b", "c"]), anchor!)).toBe(230);
  });

  it("moves on to the next listed row when its row leaves", () => {
    const anchor = captureRowsAnchor(stack(["a", "b", "c"]), ["a", "b", "c"], 130)!;
    expect(anchoredTop(stack(["a", "c"]), anchor)).toBe(100);
    expect(anchoredTop(stack(["x"]), anchor)).toBeNull();
  });

  it("has nothing to hold in an empty stack", () => {
    expect(captureRowsAnchor(stack([]), [], 0)).toBeNull();
  });
});
