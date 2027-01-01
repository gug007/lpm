import { expect, it } from "vitest";
import { placeIn } from "./placeIn";

const BEFORE = "Plan\nFirst we test.\nThen we ship.\nDone";

// The word at the place `word` has in `to`.
function found(to: string, word: string): string | null {
  const at = placeIn(BEFORE, to)(BEFORE.indexOf(word));
  return at === null ? null : to.slice(at).split(/\s/)[0];
}

it("keeps every place in the same text", () => {
  expect(placeIn(BEFORE, BEFORE)(17)).toBe(17);
});

it("moves with what was written or taken out before it", () => {
  const more = BEFORE.replace("First", "A new line.\nFirst");
  expect([found(more, "Plan"), found(more, "ship."), found(more, "Done")]).toEqual(["Plan", "ship.", "Done"]);
  expect(found(BEFORE.replace("First we test.\n", ""), "ship.")).toBe("ship.");
});

it("has no place for words that changed", () => {
  const other = BEFORE.replace("test", "review");
  expect([found(other, "we test"), found(other, "test"), found(other, "Then")]).toEqual(["we", null, "Then"]);
});

it("finds the lines between two edits", () => {
  const other = "Plan B\nFirst we test.\nThen we ship.\nAll done";
  expect([found(other, "First"), found(other, "test"), found(other, "ship.")]).toEqual(["First", "test.", "ship."]);
});
