import { describe, expect, it } from "vitest";
import { placeNote } from "./pullNotePlacing";
import type { ReviewComment } from "./reviewComments";

const note = (line: number, endLine?: number, side: "new" | "old" = "new"): ReviewComment => ({
  id: "n",
  path: "a.ts",
  side,
  line,
  endLine,
  code: "",
  body: "Why?",
});
const file = (...lines: string[]) => ({ original: "", modified: lines.join("\n") });
const at = (n: ReviewComment | null) => n && [n.line, n.endLine];

describe("placeNote", () => {
  const was = file("start()", "retry()", "}", "stop()", "}");

  it("follows its code down the file, one line or several", () => {
    const now = file("import x", "", "start()", "retry()", "}", "stop()", "}");
    expect(at(placeNote(note(2), was, now))).toEqual([4, undefined]);
    expect(at(placeNote(note(1, 2), was, now))).toEqual([3, 4]);
  });

  it("tells a repeated line by the one beside it", () => {
    const now = file("start()", "retry()", "}", "wait()", "stop()", "}");
    expect(at(placeNote(note(5), was, now))).toEqual([6, undefined]);
  });

  it("gives up when the code is gone, or can't be told apart", () => {
    expect(placeNote(note(2), was, file("start()", "}", "stop()", "}"))).toBeNull();
    expect(placeNote(note(2), file("a()", "retry()"), file("retry()", "b()", "retry()"))).toBeNull();
    expect(placeNote(note(3), was, file("}"))).toBeNull();
    expect(placeNote(note(2), was, undefined)).toBeNull();
  });

  it("stays where it is while its side is the same", () => {
    const sides = { original: "old()", modified: "new()" };
    expect(at(placeNote(note(1, undefined, "old"), sides, { original: "old()", modified: "x()" }))).toEqual([1, undefined]);
  });
});
