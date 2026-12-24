import { beforeEach, describe, expect, it, vi } from "vitest";
import { STATUS_CLOSE, STATUS_COLS, STATUS_READ, STATUS_ROWS, STATUS_TABS } from "./statusScreen.fixtures";

const RULE = "─".repeat(40);
const ESC = "\x1b";
const PAGE_DOWN = "\x1b[6~";

// Claude Code's /status as it draws it: `fits` rows of the panel at a time,
// with ↑/↓ at the edge, scrolled half a window by Page Down.
const claude = vi.hoisted(() => ({
  view: "input" as "input" | "status",
  input: "",
  fits: 40,
  top: 0,
  opens: true,
  diagnosesIn: 0,
  sent: [] as string[],
}));

const DIAGNOSTICS = STATUS_ROWS.findIndex((row) => row.includes("System diagnostics"));
const panel = () => [...STATUS_ROWS.slice(0, claude.diagnosesIn > 0 ? DIAGNOSTICS : undefined), "", STATUS_CLOSE];

function screen(): string[] {
  const { view, input, fits, top } = claude;
  if (view === "input") return ["⏺ ok", RULE, `❯ ${input}`, RULE];
  const all = panel();
  claude.diagnosesIn--;
  const shown = all.slice(top, top + fits).map((row, i, rows) => {
    const mark = i === 0 && top > 0 ? "↑" : i === rows.length - 1 && top + fits < all.length ? "↓" : "";
    return mark ? `${row.padEnd(STATUS_COLS - 1)}${mark}` : row;
  });
  return ["⏺ ok", "▔".repeat(STATUS_COLS), STATUS_TABS, "", ...shown];
}

function press(data: string) {
  claude.sent.push(data);
  const last = Math.max(0, panel().length - claude.fits);
  if (claude.view === "status") {
    if (data === PAGE_DOWN) claude.top = Math.min(last, claude.top + Math.floor(claude.fits / 2));
    if (data === ESC) claude.view = "input";
  } else if (data === "\r" && claude.input === "/status" && claude.opens) {
    Object.assign(claude, { input: "", view: "status", top: 0 });
  } else if (/^\x7f+$/.test(data)) claude.input = claude.input.slice(0, -data.length);
  else if (data !== "\r") claude.input += data;
}

vi.mock("../terminal-io", () => ({ sendTerminalInput: vi.fn(async (_id: string, data: string) => press(data)) }));
vi.mock("./agentScreen", async () => {
  const { agentInput } = await import("./rewindScreen");
  return {
    screenRows: () => screen(),
    heldInput: () => agentInput(screen()),
    screenCols: () => STATUS_COLS,
    sleep: async () => {},
    until: async <T,>(read: () => T) => read() || read() || read() || null,
  };
});

const { readStatus } = await import("./readStatus");

beforeEach(() => {
  Object.assign(claude, { view: "input", input: "", fits: 40, top: 0, opens: true, diagnosesIn: 0, sent: [] });
});

describe("readStatus", () => {
  it("reads the status and closes the panel with one Esc", async () => {
    expect(await readStatus("term")).toEqual(STATUS_READ);
    expect(claude.view).toBe("input");
    expect(claude.sent.filter((key) => key === ESC)).toHaveLength(1);
  });

  it("waits for what's wrong with Claude's setup, added after the rest", async () => {
    claude.diagnosesIn = 2;
    expect(await readStatus("term")).toEqual(STATUS_READ);
  });

  it("scrolls through a panel taller than the terminal", async () => {
    claude.fits = 7;
    expect(await readStatus("term")).toEqual(STATUS_READ);
    expect(claude.view).toBe("input");
  });

  it("leaves text in Claude's input alone", async () => {
    claude.input = "half a prompt";
    await expect(readStatus("term")).rejects.toThrow("holds text");
    expect(claude.input).toBe("half a prompt");
    expect(claude.sent).toEqual([]);
  });

  it("takes the command back out when the panel doesn't open", async () => {
    claude.opens = false;
    await expect(readStatus("term")).rejects.toThrow("didn't show its status");
    expect(claude.input).toBe("");
    expect(claude.sent).not.toContain(ESC);
  });
});
