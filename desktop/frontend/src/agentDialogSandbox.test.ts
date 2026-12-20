import { describe, expect, it } from "vitest";
import { answerKeys, parseAgentDialog } from "./agentDialog";
import { readSandboxAsk } from "./agentDialogSandbox";

const RULE = "─".repeat(80);

// Captured from Claude Code 2.1.353 in an 80-column pane (2026-12-20).
const OPEN = [
  "⏺ Bash(curl -sI https://example.org | head -1)",
  "  ⎿  HTTP/1.1 403 Not on the network sandbox's allowlist",
  "  ╭ Allow example.org in the sandbox?",
  "  ╰ ctrl+x y always · ctrl+x o this session · ctrl+x d deny · Learn more",
  "",
  "⏺ The command printed HTTP/1.1 403 Not on the network sandbox's allowlist. That",
  "  response came from the sandbox blocking the connection, not from example.org.",
  "",
  "  Please allow example.org on the sandbox prompt.",
  "",
  "✻ Worked for 7s · done 12:34 AM",
  "",
  RULE,
  "❯ ",
  RULE,
  "  storefront · Sonnet 5.5 · ctx 88% · 7d ━━━━━━━ 17% · $0.21",
  "  ⏸ manual mode on · ← 1 agent",
];

const ANSWERED = [
  "⏺ Bash(curl -sI https://example.org | head -1)",
  "  ⎿  ✔ Allowed for this session",
  "",
  RULE,
  "❯ ",
  RULE,
];

describe("Claude Code's sandbox asking about a host", () => {
  it("reads the question in the transcript, its chords as the answers", () => {
    const dialog = readSandboxAsk(OPEN)!;
    expect(dialog.question).toBe("Allow example.org in the sandbox?");
    expect(dialog.options.map((o) => [o.key, o.label])).toEqual([
      ["1", "Always"],
      ["2", "This session"],
      ["3", "Deny"],
    ]);
    expect(dialog.options.map((o) => answerKeys(dialog, o))).toEqual(["\x18y", "\x18o", "\x18d"]);
  });

  it("is no dialog that holds the message box", () => {
    expect(parseAgentDialog(OPEN, 80)).toBeNull();
  });

  it("is read past a dialog over the message box, which comes first", () => {
    const below = [
      ...OPEN.slice(0, 11),
      RULE,
      " Bash command",
      "",
      " curl -sI https://example.org | head -1",
      "",
      " Do you want to proceed?",
      " ❯ 1. Yes",
      "   2. No",
      "",
      " esc to cancel",
    ];
    expect(parseAgentDialog(below, 80)?.question).toBe("Do you want to proceed?");
    expect(readSandboxAsk(below)?.question).toBe("Allow example.org in the sandbox?");
  });

  it("is gone once answered", () => {
    expect(readSandboxAsk(ANSWERED)).toBeNull();
  });
});
