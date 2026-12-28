import { describe, expect, it } from "vitest";
import {
  RESTORE_BOTH,
  RESTORE_CHAT,
  agentInput,
  quotesPrompt,
  rewindList,
  rewindOption,
  rewindQuote,
  rewindSelected,
  showsPrompt,
  showsRewind,
  showsRewindMenu,
} from "./rewindScreen";

const LIST = `⏺ ok
▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔
  Rewind

  Restore the code and/or conversation to the point before…

    Fix it
    ⚠ No code restore

  ❯ Rewrite the checkout page so the shipping step and the payment step each get their own ro…
    3 files changed +12 -4

    First line of a prompt…
    No code changes

    (current)

  Enter to continue · Esc to cancel`.split("\n");

const MENU = `  Rewind

  Restore the conversation to the point before you sent this message:

  │ Bring the search box back

  ❯ 1. Restore code and conversation
    2. Restore conversation
    3. Restore code
    4. Summarize from here
    5. Never mind`.split("\n");

describe("rewindScreen", () => {
  it("reads the prompt the list has selected", () => {
    const picked = rewindSelected(LIST)!;
    expect(picked.startsWith("Rewrite the checkout page")).toBe(true);
    expect(showsPrompt(picked, "Rewrite the checkout page so the shipping step and the payment step each get their own route")).toBe(true);
    expect(showsPrompt(picked, "Fix it")).toBe(false);
    expect(rewindOption(LIST, RESTORE_CHAT)).toBeNull();
    const current = LIST.map((row) =>
      row.replace("  ❯ Rewrite", "    Rewrite").replace("    (current)", "  ❯ (current)"),
    );
    expect(rewindSelected(current)).toBe("(current)");
  });

  it("finds each restore in the menu by its number", () => {
    expect(rewindOption(MENU, RESTORE_BOTH)).toBe("1");
    expect(rewindOption(MENU, RESTORE_CHAT)).toBe("2");
    expect(rewindSelected(MENU)).toBeNull();
    const chatOnly = ["  Rewind", "", "  ❯ 1. Restore conversation", "    2. Never mind"];
    expect(rewindOption(chatOnly, RESTORE_BOTH)).toBeNull();
    expect(showsRewindMenu(chatOnly)).toBe(true);
  });

  it("knows a prompt by its first line", () => {
    expect(showsPrompt("Fix it", "Fix it")).toBe(true);
    expect(showsPrompt("Fix it", "Fix it now")).toBe(false);
    expect(showsPrompt("First line of a prompt…", "First line of a prompt\nsecond line")).toBe(true);
    expect(showsPrompt("…", "anything")).toBe(false);
  });

  it("knows a prompt with pictures without their marks", () => {
    expect(showsPrompt("[Image #1] Fix the header", "Fix the header")).toBe(true);
    expect(showsPrompt("[Image #1] [Image #2] Fix the header so it…", "Fix the header so it fits")).toBe(true);
    expect(showsPrompt("[Image #1]", "Fix the header")).toBe(false);
  });

  it("reads a rewound prompt back in the input", () => {
    const rule = "─".repeat(40);
    const rows = ["❯ Fix it", "", "⏺ ok", rule, "❯\u00a0Bring the search box back", rule, "  rewind-demo · Haiku"];
    expect(agentInput(rows)).toBe("Bring the search box back");
    expect(agentInput(["❯ Fix it", rule, "❯\u00a0", rule])).toBeNull();
    expect(agentInput(["❯ Fix it", rule, "!  echo cart ready", rule])).toBe("echo cart ready");
    expect(agentInput(["❯ Fix it", rule, "! ", rule])).toBeNull();
    expect(showsRewind(rows)).toBe(false);
  });

  it("reads a list whose end is out of sight", () => {
    const rows = LIST.map((row) => (row === "    (current)" ? "    ↓ 4 more" : row));
    expect(rewindList(rows)).not.toBeNull();
    expect(rewindSelected(rows)).toContain("Rewrite the checkout page");
    expect(rewindList(MENU)).toBeNull();
  });

  it("reads the prompt the menu quotes, without when it was sent", () => {
    expect(rewindQuote(MENU)).toBe("Bring the search box back");
    const aged = MENU.map((row) => row.replace("  │ Bring the search box back", "  │ Bring the search")).flatMap((row) =>
      row.endsWith("Bring the search") ? [row, "  │ box back, please…", "  │ (41m ago)"] : [row],
    );
    expect(rewindQuote(aged)).toBe("Bring the search box back, please…");
    expect(quotesPrompt(rewindQuote(aged)!, "Bring the search box back, please, and the filters")).toBe(true);
    expect(quotesPrompt(rewindQuote(aged)!, "Bring the search icon back")).toBe(false);
  });

  it("takes a quote for the prompt its first line is", () => {
    expect(quotesPrompt("Fix it please", "Fix it\nnow")).toBe(true);
    expect(quotesPrompt("Fix it", "[Image #1]")).toBe(false);
  });

  it("reads the input box of a session with a name", () => {
    const rows = ["⏺ ok", `${"─".repeat(30)} add-money-formatting ─`, "❯ Fix it", "─".repeat(52), "  auto mode on"];
    expect(agentInput(rows)).toBe("Fix it");
  });
});
