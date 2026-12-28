import { describe, expect, it } from "vitest";
import { answerKeys, parseAgentDialog } from "./agentDialog";
import { CLAUDE_AUTO_FETCH, CLAUDE_AUTO_TALL, CLAUDE_AUTO_WORKFLOW } from "./agentDialogAuto.fixtures";
import { amendBox, inputWrites } from "./agentDialogInput";

const COLS = 128;
const UP = "\x1b[A";
const DOWN = "\x1b[B";
const UNCHECKED = "Auto mode can't check actions in this session, so this one needs your approval";
const read = (lines: string[]) => parseAgentDialog(lines, COLS)!;

describe("what auto mode couldn't check", () => {
  it("is a page to fetch, asked right over the answers that Enter confirms", () => {
    const dialog = read(CLAUDE_AUTO_FETCH);
    expect(dialog.question).toBe("Do you want to allow Claude to fetch this content?");
    expect([...dialog.details, ...(dialog.more ?? [])]).toContain("url: https://example.com/prices");
    expect(dialog.remarks).toEqual([UNCHECKED]);
    expect(dialog.options).toMatchObject([
      { label: "No, and tell Claude what to do differently", selected: true, typed: false },
      { label: "Yes", selected: false, typed: false },
    ]);
    expect(dialog.options.map((option) => answerKeys(dialog, option))).toEqual(["\r", `${DOWN}\r`]);
  });

  it("is a workflow, asked at the top, over a hint of two rows", () => {
    const dialog = read(CLAUDE_AUTO_WORKFLOW);
    expect(dialog.question).toBe("Run a dynamic workflow?");
    expect([...dialog.details, ...(dialog.more ?? [])]).toContain(UNCHECKED);
    expect(dialog.options).toMatchObject([
      { label: "No", selected: true, amends: true },
      { label: "Yes, run it", selected: false, amends: true },
      { label: "View raw script", selected: false },
    ]);
    expect(dialog.options[2].amends).toBeUndefined();
    expect(answerKeys(dialog, dialog.options[2])).toBe(`${DOWN}${DOWN}\r`);
    expect(inputWrites(dialog, amendBox(dialog.options[1], "Claude"), "be quick")).toEqual([DOWN, "\t", "\x1b[200~be quick\x1b[201~", "\r"]);
  });

  it("is still a workflow with the box of its answer open", () => {
    const dialog = read(
      CLAUDE_AUTO_WORKFLOW.map((line) =>
        line
          .replace("  ❯ No", "    No")
          .replace("    Yes, run it", "  ❯ Yes, and tell Claude what to do next")
          .replace("tab to amend · ", ""),
      ),
    );
    expect(dialog.options[1]).toMatchObject({ input: true, text: "", selected: true });
    expect(answerKeys(dialog, dialog.options[0])).toBe(`${UP}\r`);
  });

  it("is the workflow, not why it needs approval, where that is drawn beside a gutter", () => {
    const dialog = read(
      CLAUDE_AUTO_WORKFLOW.flatMap((line) =>
        line.trim() === UNCHECKED ? ["  │ Auto mode can't check actions in this session, so this one needs your", "  │ approval"] : [line],
      ),
    );
    expect(dialog.question).toBe("Run a dynamic workflow?");
    expect(dialog.more).toContain("approval");
  });

  it("is still a workflow with its script shown", () => {
    const dialog = read(
      CLAUDE_AUTO_WORKFLOW.map((line) =>
        line
          .replace("  ❯ No", "    No")
          .replace("    View raw script", "  ❯ View workflow summary")
          .replace("tab to amend · ", ""),
      ),
    );
    expect(dialog.question).toBe("Run a dynamic workflow?");
    expect(dialog.options.map((option) => option.label)).toEqual(["No", "Yes, run it", "View workflow summary"]);
    expect(answerKeys(dialog, dialog.options[1])).toBe(`${UP}\r`);
  });

  it("is a command taller than the screen", () => {
    const dialog = read(CLAUDE_AUTO_TALL);
    expect(dialog.question).toBe("Do you want to proceed?");
    expect(dialog.remarks).toEqual([UNCHECKED]);
    expect(dialog.options).toMatchObject([
      { label: "No", selected: true, amends: true },
      { label: "Yes", selected: false, amends: true },
    ]);
  });

  it("isn't a list in a command's output", () => {
    const list = [" Which one?", "", " ❯ one", "   two", "", " esc to cancel"];
    expect(parseAgentDialog(list, COLS)).toBeNull();
    expect(parseAgentDialog([" Files:", " ❯ one", "   two", "", " enter to confirm · esc to cancel"], COLS)).toBeNull();
  });
});
