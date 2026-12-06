import { describe, expect, it } from "vitest";
import { parseAgentDialog } from "./agentDialog";
import { CLAUDE_BASH, CODEX_COMMAND } from "./agentDialog.fixtures";
import { amendBox, answerBox, inputWrites } from "./agentDialogInput";

const DOWN = "\x1b[B";

const AMENDED_NO = [
  " Do you want to proceed?",
  "   1. Yes",
  "   2. Yes, and always allow access to src/ from this project",
  " ❯ 3. No, and tell Claude what to do differently",
  "",
  " Esc to cancel · Tab to amend",
];

describe("a permission prompt's Tab to amend", () => {
  it("marks the yes and the no, which take words for the agent, and no other answer", () => {
    const dialog = parseAgentDialog(CLAUDE_BASH, 100)!;
    expect(dialog.options.map((o) => !!o.amends)).toEqual([true, false, false, true]);
    expect(parseAgentDialog(CODEX_COMMAND, 100)!.options.some((o) => o.amends || o.input)).toBe(false);
  });

  it("answers with the words: the arrows to the row, Tab, the text, Enter", () => {
    const dialog = parseAgentDialog(CLAUDE_BASH, 100)!;
    const no = amendBox(dialog.options[3], "Claude");
    expect(no).toMatchObject({ key: "4", label: "No, and tell Claude what to do differently", input: true, amends: true });
    expect(inputWrites(dialog, no, "  Use printf\n instead ")).toEqual([`${DOWN}${DOWN}${DOWN}`, "\t", "Use printf instead", "\r"]);
    const yes = amendBox(dialog.options[0], "Claude");
    expect(yes.label).toBe("Yes, and tell Claude what to do next");
    expect(inputWrites(dialog, yes, "then commit")).toEqual(["\t", "then commit", "\r"]);
    expect(inputWrites(dialog, yes, " ")).toEqual([]);
  });

  it("reads a no already opened with Tab as its box", () => {
    const dialog = parseAgentDialog(AMENDED_NO, 80)!;
    expect(dialog.options[2]).toMatchObject({ input: true, text: "" });
    expect(dialog.options.map((o) => !!o.amends)).toEqual([true, false, false]);
  });
});

describe("answerBox", () => {
  it("is the question's box a message goes in, none for a prompt without one", () => {
    const plan = parseAgentDialog(
      [
        "   Would you like to proceed?",
        "   ❯ 1. Yes, and use auto mode",
        "     2. Yes, manually approve edits",
        "     3. Tell Claude what to change",
        "        shift+tab to approve with this feedback",
      ],
      80,
    )!;
    expect(answerBox(plan)).toMatchObject({ key: "3", approves: true });
    expect(answerBox(parseAgentDialog(CLAUDE_BASH, 100))).toBeNull();
    expect(answerBox(null)).toBeNull();
  });
});
