import { describe, expect, it } from "vitest";
import { firstLine, turnLabel, turnUndoOf, undoConfirm, undoText, undoTitle, type UndoPlan } from "./undoTurn";

const plan = (over: Partial<UndoPlan> = {}): UndoPlan => ({
  files: 2,
  applies: true,
  later: 0,
  headMoved: false,
  others: false,
  covered: true,
  ...over,
});

describe("undoing a turn", () => {
  it("is offered for a prompt lpm saved the files before", () => {
    expect(turnUndoOf({ id: "p1", kind: "prompt", text: "Fix the header\nand the footer", checkpoint: "c1" })).toEqual({
      checkpoint: "c1",
      prompt: "Fix the header",
    });
    expect(turnUndoOf({ id: "p1", kind: "prompt", text: "Fix it" })).toBeUndefined();
    expect(turnUndoOf({ id: "t1", kind: "text", text: "Done." })).toBeUndefined();
    expect(turnUndoOf(undefined)).toBeUndefined();
  });

  it("quotes a long prompt's first line cut short", () => {
    expect(firstLine(`  ${"a".repeat(80)}\nmore`)).toBe(`${"a".repeat(59)}…`);
  });

  it("says the files go back and that lpm keeps a copy", () => {
    expect(undoTitle(plan())).toBe("Undo this turn?");
    expect(undoConfirm(plan())).toBe("Undo turn");
    expect(undoText(plan(), "Fix it")).toEqual([
      "Files go back to how they were before “Fix it”. lpm keeps a copy, so you can bring it back.",
    ]);
  });

  it("offers every file going back when the turn's changes won't come off alone", () => {
    const whole = plan({ applies: false, later: 2, headMoved: true });
    expect(undoTitle(whole)).toBe("Rewind files to before this turn?");
    expect(undoConfirm(whole)).toBe("Rewind files");
    expect(undoText(whole)).toEqual([
      "Files this turn changed were changed again since, so it can't be undone alone. Every file goes back to how it was before this turn. lpm keeps a copy, so you can bring it back.",
      "2 later turns changed files too. Their changes go as well.",
      "Commits made since stay on the branch.",
    ]);
    expect(undoText(plan({ applies: false, later: 1 }))[1]).toBe("1 later turn changed files too. Its changes go as well.");
  });

  it("says when another agent worked in the folder since", () => {
    expect(undoText(plan({ others: true }))[1]).toBe("Another agent has worked in this folder since. Its changes stay.");
    expect(undoText(plan({ applies: false, others: true }))[1]).toBe("Another agent has worked in this folder since. Its changes go too.");
  });

  it("lists a turn by the files it changed", () => {
    expect(turnLabel({ id: "c1", at: 0, files: 1 })).toBe("1 file");
    expect(turnLabel({ id: "c1", at: 0, files: 3 })).toBe("3 files");
    expect(turnLabel({ id: "c1", at: 0 })).toBe("Still working");
  });
});
