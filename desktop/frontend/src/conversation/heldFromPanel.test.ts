import { beforeEach, describe, expect, it, vi } from "vitest";

const io = vi.hoisted(() => ({
  rows: [] as string[],
  dialog: null as unknown,
  views: [] as string[],
  written: [] as string[],
  toasts: [] as { message: string; action: { label: string; onClick: () => void } }[],
}));
vi.mock("./agentScreen", () => ({ screenRows: () => io.rows }));
vi.mock("../agentDialogScreen", () => ({ readAgentDialog: () => io.dialog }));
vi.mock("./agentTabView", () => ({ setAgentTabView: (view: string) => io.views.push(view) }));
vi.mock("../terminal-io", () => ({ sendTerminalInput: async (_: string, data: string) => io.written.push(data) }));
vi.mock("../notifications/toast", () => ({
  toast: {
    error: (message: string, options: { action: { label: string; onClick: () => void } }) =>
      io.toasts.push({ message, action: options.action }),
  },
}));

import { heldFromPanel } from "./heldFromPanel";

const RULE = "─".repeat(80);
// Claude Code 2.1.339's /cost, and its input box.
const COST = ["▔".repeat(80), "  Settings  Status   Config   Usage   Stats", "  Estimated cost:  $0.04", "", "  ←/→ to switch · r to retry · Esc to close", ""];
const INPUT = ["❯ /cost", "", RULE, "❯ ", RULE, "  ⏵⏵ auto mode on (shift+tab to cycle) · esc to interrupt"];

beforeEach(() => {
  Object.assign(io, { rows: COST, dialog: null, views: [], written: [], toasts: [] });
});

describe("heldFromPanel", () => {
  it("holds a prompt back from a panel, and closes it with one Esc", () => {
    expect(heldFromPanel("t", "claude")).toBe(true);
    expect(io.toasts[0].message).toBe("Claude has something open in the terminal");
    expect(io.toasts[0].action.label).toBe("Close it");
    io.toasts[0].action.onClick();
    expect(io.written).toEqual(["\x1b"]);
  });

  it("knows a panel taller than the screen by its edge", () => {
    io.rows = [...COST.slice(0, 3), "  Skills                  % of usage", `${" ".repeat(79)}↓`];
    expect(heldFromPanel("t", "claude")).toBe(true);
    expect(io.toasts[0].action.label).toBe("Close it");
  });

  it("sends no Esc once the panel is gone, where it would stop Claude", () => {
    heldFromPanel("t", "claude");
    io.rows = INPUT;
    io.toasts[0].action.onClick();
    expect(io.written).toEqual([]);
  });

  it("only shows what Esc would cancel", () => {
    io.rows = [RULE, "  Rewind", "  Enter to continue · Esc to cancel"];
    expect(heldFromPanel("t", "claude")).toBe(true);
    expect(io.toasts[0].action.label).toBe("Show terminal");
    io.toasts[0].action.onClick();
    expect(io.views).toEqual(["terminal"]);
    expect(io.written).toEqual([]);
  });

  it("lets a prompt through to the input box, a question and a screen still blank", () => {
    for (const rows of [INPUT, [], ["", ""]]) {
      io.rows = rows;
      expect(heldFromPanel("t", "claude")).toBe(false);
    }
    io.rows = COST;
    io.dialog = {};
    expect(heldFromPanel("t", "claude")).toBe(false);
    expect(io.toasts).toEqual([]);
  });

  it("holds a prompt back from a panel of Codex's, not from its input box", () => {
    io.rows = ["  >_ Session status", "   Overview   Configuration   Session", "  Limits:  not available", "  ←/→ tabs · ↑/↓/j/k select · c copy all · esc close"];
    expect(heldFromPanel("t", "codex")).toBe(true);
    expect(io.toasts[0].message).toBe("Codex has something open in the terminal");
    io.toasts[0].action.onClick();
    expect(io.written).toEqual(["\x1b"]);

    io.rows = ["  Resume a previous session", "› 2h ago  Fix the cart", "  enter resume · esc back"];
    expect(heldFromPanel("t", "codex")).toBe(true);
    expect(io.toasts[1].action.label).toBe("Show terminal");

    io.rows = ["• Working (2s • esc to interrupt)", "› Ask Codex to do anything", "  gpt-6.3-astra medium · ~/shop", "  ← for agents · ? for shortcuts"];
    expect(heldFromPanel("t", "codex")).toBe(false);
  });
});
