import { expect, it } from "vitest";
import { diffTexts, lineChanges } from "./lineDiff";

const lines = (text: string) => text.split(" ");

it("finds the lines that changed", () => {
  expect(lineChanges(lines("a b c d"), lines("a b c d"))).toEqual([]);
  expect(lineChanges(lines("a b c d"), lines("a x c d e"))).toEqual([
    { from: 1, to: 2, start: 1, end: 2 },
    { from: 4, to: 4, start: 4, end: 5 },
  ]);
  expect(lineChanges(lines("a b c"), lines("a c"))).toEqual([{ from: 1, to: 2, start: 1, end: 1 }]);
});

it("numbers both sides of a diff", () => {
  expect(diffTexts("a\nb\nc\n", "a\nx\nc\nd\n")).toEqual([
    { kind: "code", type: "ctx", text: "a", oldNo: 1, newNo: 1 },
    { kind: "code", type: "del", text: "b", oldNo: 2, newNo: null },
    { kind: "code", type: "add", text: "x", oldNo: null, newNo: 2 },
    { kind: "code", type: "ctx", text: "c", oldNo: 3, newNo: 3 },
    { kind: "code", type: "add", text: "d", oldNo: null, newNo: 4 },
  ]);
  expect(diffTexts("", "a\n")).toEqual([{ kind: "code", type: "add", text: "a", oldNo: null, newNo: 1 }]);
});
