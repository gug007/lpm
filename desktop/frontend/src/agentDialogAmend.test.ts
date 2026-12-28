import { describe, expect, it } from "vitest";
import { answerKeys, parseAgentDialog } from "./agentDialog";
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
    expect(inputWrites(dialog, no, "  Use printf\n instead ")).toEqual([`${DOWN}${DOWN}${DOWN}`, "\t", "\x1b[200~Use printf\rinstead\x1b[201~", "\r"]);
    const yes = amendBox(dialog.options[0], "Claude");
    expect(yes.label).toBe("Yes, and tell Claude what to do next");
    expect(inputWrites(dialog, yes, "then commit")).toEqual(["\t", "\x1b[200~then commit\x1b[201~", "\r"]);
    expect(inputWrites(dialog, yes, " ")).toEqual([]);
  });

  it("reads a no already opened with Tab as its box", () => {
    const dialog = parseAgentDialog(AMENDED_NO, 80)!;
    expect(dialog.options[2]).toMatchObject({ input: true, text: "" });
    expect(dialog.options.map((o) => !!o.amends)).toEqual([true, false, false]);
  });

  it("leaves a box with words begun in it by the arrows, where a number would be one more word", () => {
    for (const hint of [" esc to cancel", " ctrl+x ctrl+k twice to stop background agents · esc to cancel"]) {
      const rows = [" Do you want to proceed?", " ❯ 1. Yes, be quick", "   2. Yes, and switch to auto mode", "   3. No", "", hint];
      const dialog = parseAgentDialog(rows, 80)!;
      expect(dialog.options[0].label).toBe("Yes, be quick");
      expect(dialog.options.map((option) => answerKeys(dialog, option))).toEqual(["\r", `${DOWN}\r`, `${DOWN}${DOWN}\r`]);
    }
    const plain = parseAgentDialog(CLAUDE_BASH, 100)!;
    expect(answerKeys(plain, plain.options[3])).toBe("4");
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
