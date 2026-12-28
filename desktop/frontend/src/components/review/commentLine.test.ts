import { describe, expect, it } from "vitest";
import { commentLine } from "./commentLine";

describe("commentLine", () => {
  const now = ["// header", "import a", "import b", "run()", "end()", "run()"];
  const at = (c: { line?: number; endLine?: number; edit?: string; code: string }) =>
    commentLine(c, now.length, (line) => now[line - 1]);

  it("follows a comment left on an edit to where its line is now", () => {
    expect(at({ line: 2, edit: "e1", code: "import b" })).toBe(3);
    expect(at({ line: 5, edit: "e1", code: "import b" })).toBe(3);
    expect(at({ line: 1, endLine: 2, edit: "e1", code: "import a\nimport b  " })).toBe(3);
    expect(at({ line: 9, edit: "e1", code: "import a" })).toBe(2);
  });

  it("takes the nearest of the lines that say the same", () => {
    expect(at({ line: 4, edit: "e1", code: "run()" })).toBe(4);
    expect(at({ line: 6, edit: "e1", code: "run()" })).toBe(6);
  });

  it("keeps the number of a line that's gone, and of a comment on the file itself", () => {
    expect(at({ line: 2, edit: "e1", code: "import z" })).toBe(2);
    expect(at({ line: 9, edit: "e1", code: "import z" })).toBe(6);
    expect(at({ line: 2, code: "import b" })).toBe(2);
    expect(at({ code: "" })).toBe(6);
  });
});
