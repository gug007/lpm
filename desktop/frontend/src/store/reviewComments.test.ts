import { beforeEach, describe, expect, it } from "vitest";
import { takeFocus, useReviewComments } from "./reviewComments";

describe("review comments", () => {
  beforeEach(() => useReviewComments.setState({ byProject: {}, drafts: {} }));

  it("opens a saved comment to edit with its words, ready to type in", () => {
    const { start, type, save, edit } = useReviewComments.getState();
    const id = start("p", { path: "a.ts", side: "new", line: 3, code: "x" });
    takeFocus(id);
    type(id, "Rename it.");
    save("p", id);

    edit("p", id);
    expect(useReviewComments.getState().drafts[id]).toBe("Rename it.");
    expect(takeFocus(id)).toBe(true);

    edit("p", id);
    expect(takeFocus(id)).toBe(false);
  });

  it("opens one box for each edit a line is commented in, and in Review the one that says its line", () => {
    const { start } = useReviewComments.getState();
    const line = { path: "a.ts", side: "new" as const, line: 11 };
    const first = start("p", { ...line, code: "import b", edit: "e1" });
    const second = start("p", { ...line, code: "import a", edit: "e2" });
    expect(second).not.toBe(first);
    expect(start("p", { ...line, code: "import a", edit: "e2" })).toBe(second);
    expect(start("p", { ...line, code: "import a" })).toBe(second);
    const third = start("p", { ...line, code: "import c" });
    expect([first, second]).not.toContain(third);
  });
});
