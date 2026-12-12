import { describe, expect, it } from "vitest";
import { parseAgentDialog } from "./agentDialog";

const SOLID = "────────────────────────────────────────────────────────────────────────────────";
const DASHED = "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌";

const COMPOUND_COMMAND = [
  SOLID,
  " Bash command",
  " Find the prices",
  DASHED,
  " cd src && touch price.tmp && npm --version",
  DASHED,
  " │ Compound command contains cd with write operation - manual approval required",
  " │ to prevent path resolution bypass",
  " Do you want to proceed?",
  " ❯ 1. Yes",
  "   2. Yes, and don't ask again for touch price.tmp and npm --version commands",
  "      in /work/storefront",
  "   3. Yes, and switch to auto mode · auto mode handles these prompts for you",
  "   4. No",
  " tab to amend · esc to cancel",
];

const MCP_TOOL = [
  SOLID,
  " Tool use",
  " cafe — Order Coffee Tool: (MCP)",
  DASHED,
  ' drink: "flat white"',
  ' size: "large"',
  DASHED,
  " About the cafe — Order Coffee Tool:",
  " │ Order a coffee for pickup",
  " │ This tool: cafe — Order Coffee",
  " Do you want to proceed?",
  " ❯ 1. Yes",
  "   2. Yes, and don't ask again for this tool in this project",
  "   3. No",
  " tab to amend · esc to cancel",
];

const UNCHECKED_VARIABLE = [
  SOLID,
  " Bash command",
  " Check each script and write the result",
  DASHED,
  " │ for f in $(find . -name '*.js'); do node --check \"$f\" || exit 1; done",
  DASHED,
  " A variable in this command can't be checked before it runs",
  " Do you want to proceed?",
  " ❯ 1. Yes",
  "   2. Yes, and switch to auto mode · auto mode handles these prompts for you",
  "   3. No",
  " tab to amend · esc to cancel",
];

const EDIT = [
  SOLID,
  " Edit file",
  " src/cart.py",
  DASHED,
  "  8      quantity: int = 1",
  "  9  +   note: str = \"\"",
  DASHED,
  " Do you want to make this edit to cart.py?",
  " ❯ 1. Yes",
  "   2. Yes, and switch to accept edits (shift+tab)",
  "   3. No",
];

describe("what Claude says about the call above its question", () => {
  it("joins a warning the CLI wrapped beside its gutter", () => {
    const dialog = parseAgentDialog(COMPOUND_COMMAND, 80)!;
    expect(dialog.question).toBe("Do you want to proceed?");
    expect(dialog.remarks).toEqual([
      "Compound command contains cd with write operation - manual approval required to prevent path resolution bypass",
    ]);
  });

  it("keeps an MCP tool's name and description, line by line", () => {
    expect(parseAgentDialog(MCP_TOOL, 80)!.remarks).toEqual([
      "About the cafe — Order Coffee Tool:",
      "Order a coffee for pickup",
      "This tool: cafe — Order Coffee",
    ]);
  });

  it("reads a warning without a gutter", () => {
    expect(parseAgentDialog(UNCHECKED_VARIABLE, 80)!.remarks).toEqual([
      "A variable in this command can't be checked before it runs",
    ]);
  });

  it("has none when only the question is under the last rule", () => {
    expect(parseAgentDialog(EDIT, 80)!.remarks).toBeUndefined();
  });

  it("has none without a dashed rule", () => {
    const plain = [SOLID, " Bash command", " ls", "", " Do you want to proceed?", " ❯ 1. Yes", "   2. No"];
    expect(parseAgentDialog(plain, 80)!.remarks).toBeUndefined();
  });
});
