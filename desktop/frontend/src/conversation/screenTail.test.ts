import { describe, expect, it } from "vitest";
import { screenTail } from "./screenTail";

const RULE = "─".repeat(40);

describe("screenTail", () => {
  it("keeps the last rows that hold words, without their shared indent", () => {
    const rows = [
      RULE,
      " Sign in",
      "",
      " Your session expired.",
      " ❯ 1. Open the browser",
      "   2. Paste a code",
      "",
    ];
    expect(screenTail(rows)).toEqual([
      "Sign in",
      "Your session expired.",
      "❯ 1. Open the browser",
      "  2. Paste a code",
    ]);
  });

  it("drops the box drawn around a question and keeps its words", () => {
    const rows = ["╭──────────╮", "│ Continue? │", "│ Press Enter │", "╰──────────╯"];
    expect(screenTail(rows)).toEqual(["Continue?", "Press Enter"]);
  });

  it("keeps only OpenCode's question, without its sidebar", () => {
    const rows = [
      "     Build · Big Pickle",
      "                                                                  ⬖ Getting started",
      "  ┃",
      "  ┃  △ Permission required                                        use other models, including",
      "  ┃                                                               Claude, GPT, Gemini etc",
      "  ┃  $ rm -rf dist",
      "  ┃           && npm run build",
      "  ┃",
      "  ┃   Allow once   Always allow   Reject          ctrl+f fullscreen  ⇆ select  enter confirm",
      "  ┃                                                               /repo:main",
      "",
    ];
    expect(screenTail(rows)).toEqual([
      "△ Permission required",
      "$ rm -rf dist",
      "         && npm run build",
      " Allow once   Always allow   Reject",
    ]);
  });

  it("keeps only the last eight", () => {
    const rows = Array.from({ length: 12 }, (_, i) => `line ${i + 1}`);
    expect(screenTail(rows)).toEqual(rows.slice(4));
  });

  it("shows nothing when the agent's own input box waits at the bottom", () => {
    const rows = ["⏺ Done. Want me to push it?", "", RULE, "❯ ", RULE, "  ? for shortcuts"];
    expect(screenTail(rows)).toEqual([]);
  });

  it("shows nothing for a blank screen", () => {
    expect(screenTail(["", "   ", ""])).toEqual([]);
  });
});
