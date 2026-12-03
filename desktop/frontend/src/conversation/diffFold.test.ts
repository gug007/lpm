import { describe, expect, it } from "vitest";
import { parseDiffRows } from "../components/diffRows";
import { changedSpans, foldDiff, wordChanges } from "./diffFold";

const shown = (diff: string) =>
  foldDiff(parseDiffRows(diff)).map((entry) =>
    entry.kind === "fold" ? `⋯${entry.rows.length}` : entry.row.kind === "code" ? entry.row.text : entry.row.kind,
  );

describe("foldDiff", () => {
  it("keeps a line beside each change and folds the unchanged run between, not a lone line", () => {
    const diff = ["@@ -1,9 +1,9 @@", " a", " b", "-c", "+C", " d", " e", " f", " g", "-h", "+H", " i"].join("\n");
    expect(shown(diff)).toEqual(["hunk", "a", "b", "c", "C", "d", "⋯2", "g", "h", "H", "i"]);
  });

  it("leaves a run too short to fold", () => {
    const diff = ["@@ -1,4 +1,4 @@", "-a", "+A", " b", " c", "-d", "+D"].join("\n");
    expect(shown(diff)).toEqual(["hunk", "a", "A", "b", "c", "d", "D"]);
  });
});

describe("changedSpans", () => {
  it("marks the words that changed", () => {
    expect(changedSpans("title: API Keys", "title: Authentication")).toEqual({ removed: [7, 15], added: [7, 21] });
  });

  it("marks nothing for lines that share nothing or are the same", () => {
    expect(changedSpans("foo", "bar")).toBeNull();
    expect(changedSpans("same line", "same line")).toBeNull();
  });

  it("pairs the nth removed line with the nth added", () => {
    const rows = parseDiffRows(["@@ -1,2 +1,2 @@", "-let a = 1;", "-let b = 2;", "+let a = 3;", "+const b = 2;"].join("\n"));
    expect([...wordChanges(rows).keys()]).toEqual([1, 3, 2, 4]);
  });
});
