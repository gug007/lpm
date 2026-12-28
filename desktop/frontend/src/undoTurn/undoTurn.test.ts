import { describe, expect, it } from "vitest";
import { firstLine, tellAgentText, turnLabel, turnUndoOf, undoConfirm, undoneLabel, undoText, undoTitle, type UndoPlan } from "./undoTurn";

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

  it("names the files the turn's edits did", () => {
    const edit = (id: string, path: string) => ({ id, kind: "tool", what: "edit", verb: "Edited", path, state: "done" }) as const;
    const prompt = { id: "p1", kind: "prompt", text: "Fix it", checkpoint: "c1" } as const;
    const turn = [prompt, edit("e1", "/app/.env"), edit("e2", "/app/a.ts"), edit("e3", "/app/.env")];
    expect(turnUndoOf(prompt, turn)?.paths).toEqual(["/app/.env", "/app/a.ts"]);
  });

  it("quotes a long prompt's first line cut short", () => {
    expect(firstLine(`  ${"a".repeat(80)}\nmore`)).toBe(`${"a".repeat(59)}…`);
  });

  it("says the files go back and that lpm keeps a copy", () => {
    expect(undoTitle(plan())).toBe("Undo this turn?");
    expect(undoConfirm(plan())).toBe("Undo turn");
    expect(undoText(plan(), { prompt: "Fix it" })).toEqual([
      "2 files go back to how they were before “Fix it”. lpm keeps a copy, so you can bring it back.",
    ]);
  });

  it("counts the files that go back", () => {
    expect(undoText(plan({ files: 1 }))[0]).toContain("1 file goes back to how it was before this turn.");
  });

  it("asks about one file by its name", () => {
    const file = { path: "/work/src/a.ts", name: "a.ts", from: "src/a.ts" };
    expect(undoTitle(plan(), { file })).toBe("Undo this file?");
    expect(undoConfirm(plan(), { file })).toBe("Undo file");
    expect(undoText(plan(), { file, prompt: "Fix it" })).toEqual([
      "a.ts goes back to how it was before “Fix it”. The turn's other files stay as they are. lpm keeps a copy, so you can bring it back.",
    ]);
    const made = plan({ list: [{ path: "src/a.ts", added: 3, removed: 0, created: true }] });
    expect(undoText(made, { file })).toEqual([
      "a.ts wasn't there before this turn, so it's deleted. lpm keeps a copy, so you can bring it back.",
    ]);
    expect(undoneLabel(plan(), { file })).toBe("a.ts undone");
    expect(tellAgentText("Fix it", file.from)).toBe("I undid the changes to src/a.ts from the turn starting “Fix it”.");
  });

  it("says a renamed file gets its old name back", () => {
    const file = { path: "/work/src/basket.py", name: "basket.py", from: "src/basket.py" };
    const renamed = (from: string) => plan({ list: [{ path: "src/basket.py", added: 1, removed: 1, from }] });
    expect(undoText(renamed("src/cart.py"), { file, prompt: "Rename it" })).toEqual([
      "basket.py goes back to being cart.py, as it was before “Rename it”. The turn's other files stay as they are. lpm keeps a copy, so you can bring it back.",
    ]);
    expect(undoText(renamed("lib/basket.py"), { file })[0]).toContain("goes back to being lib/basket.py, as");
  });

  it("names the files lpm has no copy of", () => {
    const missing = (...uncovered: string[]) => undoText(plan({ covered: false, uncovered }))[1];
    expect(missing(".env")).toBe("lpm has no copy of .env, so it stays as it is.");
    expect(missing(".env", "debug.log")).toBe("lpm has no copy of .env and debug.log, so they stay as they are.");
    expect(missing(".env", "debug.log", "a", "b")).toBe("lpm has no copy of .env, debug.log and 2 more, so they stay as they are.");
    expect(undoText(plan({ uncovered: [] }))).toHaveLength(1);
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
