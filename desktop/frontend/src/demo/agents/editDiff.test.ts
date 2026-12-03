import { describe, expect, it } from "vitest";
import { unifiedDiff } from "./editDiff";

describe("unifiedDiff", () => {
  it("keeps three lines of context round each change", () => {
    const before = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"].join("\n");
    const after = ["a", "b", "c", "d", "E", "f", "g", "h", "i", "j", "k"].join("\n");
    expect(unifiedDiff(before, after)).toBe(
      ["@@ -2,9 +2,10 @@", " b", " c", " d", "-e", "+E", " f", " g", " h", " i", " j", "+k"].join("\n"),
    );
  });

  it("splits changes far apart into hunks, and says nothing of equal files", () => {
    const lines = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`);
    const after = [...lines];
    after[1] = "two";
    after[17] = "eighteen";
    const diff = unifiedDiff(lines.join("\n"), after.join("\n"));
    expect(diff.split("\n").filter((l) => l.startsWith("@@"))).toEqual(["@@ -1,5 +1,5 @@", "@@ -15,6 +15,6 @@"]);
    expect(unifiedDiff("same", "same")).toBe("");
  });
});
