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
    const dialog = readSandboxAsk(OPEN, 80)!;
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
    expect(readSandboxAsk(below, 80)?.question).toBe("Allow example.org in the sandbox?");
  });

  // Captured from Claude Code 2.1.357 (2026-12-24).
  it("reads one about a folder, over two rows with what a yes means", () => {
    const folder = [
      "  ⎿  cat: /Users/Shared/lpm-qa/cq/outside/note.txt: Operation not permitted",
      "  ╭ Allow /Users/Shared/lpm-qa/cq/outside in the sandbox? Sandboxed commands",
      "  │ could then read it",
      "  ╰ ctrl+x o this session · ctrl+x d deny · Learn more",
      ...OPEN.slice(4),
    ];
    const dialog = readSandboxAsk(folder, 80)!;
    expect(dialog.question).toBe("Allow /Users/Shared/lpm-qa/cq/outside in the sandbox?");
    expect(dialog.details).toEqual(["Sandboxed commands could then read it"]);
    expect(dialog.options.map((o) => [o.label, answerKeys(dialog, o)])).toEqual([
      ["This session", "\x18o"],
      ["Deny", "\x18d"],
    ]);
  });

  it("joins a folder too long for its row", () => {
    const long = [
      "  ╭ Allow /Users/Shared/storefront/packages/checkout/src/components/payment/prov",
      "  │ iders/stripe in the sandbox? Sandboxed commands could then read it",
      "  ╰ ctrl+x o this session · ctrl+x d deny · Learn more",
    ];
    expect(readSandboxAsk(long, 80)!.question).toBe(
      "Allow /Users/Shared/storefront/packages/checkout/src/components/payment/providers/stripe in the sandbox?",
    );
  });

  it("is no table or tree the agent wrote", () => {
    expect(readSandboxAsk(["  ╭ Build", "  │ ok", "  ╰ ctrl+x o this session · ctrl+x d deny"], 80)).toBeNull();
    expect(readSandboxAsk(["  ╭ Ready to ship?", "  ╰ yes"], 80)).toBeNull();
  });

  it("is gone once answered", () => {
    expect(readSandboxAsk(ANSWERED, 80)).toBeNull();
  });
});
