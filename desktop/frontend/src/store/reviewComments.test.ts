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
});
