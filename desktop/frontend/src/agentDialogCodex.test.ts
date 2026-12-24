import { describe, expect, it } from "vitest";
import { parseAgentDialog } from "./agentDialog";
import { CODEX_LONG_WORD, CODEX_PUBLISH, CODEX_TOUCH } from "./agentDialogCodex.fixtures";

const read = (lines: string[]) => parseAgentDialog(lines, 80)!;

describe("Codex's command approval in a narrow tab", () => {
  it("leaves out the row that says the command is running", () => {
    expect(read(CODEX_PUBLISH)).toMatchObject({
      question: "Would you like to run the following command?",
      details: [
        "Environment: local",
        "Reason: Publish the storefront package?",
        "$ npm publish --access public --tag next",
      ],
    });
    expect(read(CODEX_TOUCH).question).toBe("Would you like to run the following command?");
  });

  it("keeps the space a label was broken at", () => {
    expect(read(CODEX_PUBLISH).options[1].label).toBe(
      "Yes, and don't ask again for commands that start with `npm publish --access public --tag next`",
    );
    expect(read(CODEX_TOUCH).options[1].label).toBe(
      "Yes, and don't ask again for commands that start with `touch approved.txt`",
    );
  });

  it("puts a word cut in two back together", () => {
    expect(read(CODEX_LONG_WORD).options[1].label).toBe(`Yes, always run /work/${"a".repeat(90)}`);
  });
});
