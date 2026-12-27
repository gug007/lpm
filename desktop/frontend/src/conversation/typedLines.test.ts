// @vitest-environment happy-dom
import { Terminal } from "@xterm/xterm";
import { describe, expect, it } from "vitest";
import { agentInput } from "./rewindScreen";
import { typedLines } from "./typedLines";

async function terminal(text: string): Promise<Terminal> {
  const term = new Terminal({ cols: 60, rows: 6, allowProposedApi: true });
  await new Promise<void>((resolve) => term.write(text, resolve));
  return term;
}

const RULE = "─".repeat(60);
// Claude Code 2.1.337's input box, as it drew it.
const box = (input: string) => [RULE, `\x1b[39m❯\x1b[39m ${input}`, RULE, "  storefront · Haiku 5.5"].join("\r\n");

describe("typedLines", () => {
  it("leaves out the suggestion Claude shows faint in its empty input box", async () => {
    const term = await terminal(box(`\x1b[2mTry "how do I log an error?"\x1b[0m`));
    expect(agentInput(typedLines(term, 0, 4))).toBeNull();
  });

  it("leaves out the hint's first letter under Claude's cursor", async () => {
    const term = await terminal(box(`\x1b[7mP\x1b[0;2mress up to edit queued messages\x1b[0m`));
    expect(agentInput(typedLines(term, 0, 4))).toBeNull();
  });

  it("keeps what was typed, a paste's stand-in included", async () => {
    expect(agentInput(typedLines(await terminal(box("/status")), 0, 4))).toBe("/status");
    expect(agentInput(typedLines(await terminal(box("\x1b[7m/\x1b[0mstatus")), 0, 4))).toBe("/status");
    expect(agentInput(typedLines(await terminal(box("[Pasted text #1 +30 lines]")), 0, 4))).toBe(
      "[Pasted text #1 +30 lines]",
    );
  });
});
