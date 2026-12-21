import { describe, expect, it } from "vitest";
import { answerKeys, parseAgentDialog } from "./agentDialog";
import { CLAUDE_ASK_FOLDED, CLAUDE_ASK_UNFOLDED, CLAUDE_LONG_FILE } from "./agentDialogFold.fixtures";

const COLS = 80;

describe("a dialog taller than the screen", () => {
  it("says how much of its top is folded away", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_FOLDED, COLS)!;
    expect(dialog.folded).toBe(6);
    expect(dialog.question.split("\n")[0]).toBe("1. Finding 1 about the checkout.");
    expect(dialog.options.map((option) => option.label)).toEqual(["Payment", "Cart", "Type something."]);
  });

  it("can be submitted with its tabs folded away", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_FOLDED, COLS)!;
    expect(dialog.submit?.label).toBe("Submit");
    expect(dialog.options.map((option) => option.checked)).toEqual([true, false, false]);
    expect(answerKeys(dialog, dialog.submit!)).toBe("\t\r");
  });

  it("is read from its first line once drawn whole", () => {
    const dialog = parseAgentDialog(CLAUDE_ASK_UNFOLDED, COLS)!;
    expect(dialog.folded).toBeUndefined();
    expect(dialog.question).toMatch(/^I went through the whole checkout:/);
    expect(dialog.question).toMatch(/Which parts should I fix\?$/);
    expect(dialog.question.split("\n")).toHaveLength(35);
  });

  it("shows every line of a file a sub-agent writes, and whose it is", () => {
    const dialog = parseAgentDialog(CLAUDE_LONG_FILE, COLS)!;
    expect(dialog.question).toBe("Do you want to create prices.js?");
    const shown = [...dialog.details, ...(dialog.more ?? [])];
    expect(shown.slice(0, 3)).toEqual([
      "Create file · from the general-purpose agent",
      "src/prices.js",
      "1 export const item1 = 1;",
    ]);
    expect(shown).toHaveLength(72);
  });

  it("keeps to the last rows where nothing marks its top", () => {
    const said = Array.from({ length: 60 }, (_, i) => `  Line ${i + 1} of what the agent said.`);
    const dialog = parseAgentDialog([...said, "", "  Run the tests?", "  › 1. Yes", "    2. No"], COLS)!;
    expect([...dialog.details, ...(dialog.more ?? [])]).toHaveLength(23);
  });
});
