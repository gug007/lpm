import { expect, it } from "vitest";
import { askScroll } from "./askScroll";

it("keeps a short text whole and lets a long one give way", () => {
  expect(askScroll("npm run build")).toContain("shrink-0");
  expect(askScroll(Array(20).fill("a line").join("\n"))).toContain("min-h-24");
  expect(askScroll("x".repeat(900))).toContain("min-h-24");
});
