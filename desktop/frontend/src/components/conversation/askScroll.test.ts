import { expect, it } from "vitest";
import { askRoom } from "./askScroll";

it("keeps a short text whole and lets a long one give way", () => {
  expect(askRoom("npm run build")).toContain("shrink-0");
  expect(askRoom(Array(20).fill("a line").join("\n"))).toContain("min-h-24");
  expect(askRoom("x".repeat(900))).toContain("min-h-24");
});
