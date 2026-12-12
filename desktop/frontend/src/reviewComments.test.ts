import { beforeEach, describe, expect, it } from "vitest";
import { reviewPrompt, type ReviewComment } from "./reviewComments";
import { projectComments, useReviewComments } from "./store/reviewComments";

const c = (over: Partial<ReviewComment>): ReviewComment => ({
  id: "x",
  path: "src/a.ts",
  side: "new",
  line: 1,
  code: "",
  body: "Fix this",
  ...over,
});

describe("reviewPrompt", () => {
  it("puts each comment under its file, line and quoted code, in reading order", () => {
    const text = reviewPrompt([
      c({ id: "2", path: "src/b.ts", line: 40, endLine: 42, code: "one\ntwo  \nthree", body: "Split this up." }),
      c({ id: "1", path: "src/a.ts", line: 12, code: "const token = read();", body: " Rename to sessionToken. " }),
    ]);
    expect(text).toBe(
      [
        "I reviewed your changes and left 2 comments. Please address each one:",
        "src/a.ts:12\n> const token = read();\nRename to sessionToken.",
        "src/b.ts:40-42\n> one\n> two\n> three\nSplit this up.",
      ].join("\n\n"),
    );
  });

  it("says when the lines are from the old version, and leaves out numbers it doesn't have", () => {
    const text = reviewPrompt([c({ side: "old", line: 7, code: "gone()", body: "Why remove this?" })]);
    expect(text).toBe(
      "I reviewed your changes and left a comment. Please address it:\n\nsrc/a.ts:7 (old version)\n> gone()\nWhy remove this?",
    );
    expect(reviewPrompt([c({ line: undefined, code: "", body: "Hm" })])).toContain("\n\nsrc/a.ts\nHm");
  });

  it("cuts a long quote short and skips comments still being written", () => {
    const code = Array.from({ length: 12 }, (_, i) => `l${i}`).join("\n");
    const text = reviewPrompt([c({ code }), c({ id: "y", body: "" })]);
    expect(text).toContain("> l7\n> …\nFix this");
    expect(text).not.toContain("l8");
    expect(text.startsWith("I reviewed your changes and left a comment.")).toBe(true);
  });
});

describe("review comments store", () => {
  beforeEach(() => useReviewComments.setState({ byProject: {}, drafts: {} }));
  const at = { path: "a.ts", side: "new" as const, line: 3, code: "x" };

  it("opens one box per line, keeps typing apart from the list, and saves trimmed", () => {
    const { start, type, save } = useReviewComments.getState();
    const id = start("p", at);
    expect(start("p", at)).toBe(id);
    const list = projectComments("p");
    type(id, "  Rename  ");
    expect(projectComments("p")).toBe(list);
    save("p", id);
    expect(projectComments("p")).toEqual([{ ...at, id, body: "Rename" }]);
    expect(useReviewComments.getState().drafts[id]).toBeUndefined();
  });

  it("drops a box closed or saved empty, and keeps a saved comment when its edit is cancelled", () => {
    const { start, type, save, cancel, edit } = useReviewComments.getState();
    const empty = start("p", at);
    cancel("p", empty);
    expect(projectComments("p")).toEqual([]);
    const blank = start("p", at);
    type(blank, "   ");
    save("p", blank);
    expect(projectComments("p")).toEqual([]);
    const kept = start("p", at);
    type(kept, "Keep");
    save("p", kept);
    edit("p", kept);
    type(kept, "Changed");
    cancel("p", kept);
    expect(projectComments("p")[0].body).toBe("Keep");
  });

  it("clears one project and leaves the others", () => {
    const { start, type, save, clear } = useReviewComments.getState();
    for (const p of ["p", "q"]) {
      const id = start(p, at);
      type(id, "note");
      save(p, id);
    }
    clear("p");
    expect(projectComments("p")).toEqual([]);
    expect(projectComments("q")).toHaveLength(1);
  });
});
