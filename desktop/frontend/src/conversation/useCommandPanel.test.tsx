// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PendingPrompt } from "./pending";

const tab = vi.hoisted(() => ({ rows: [] as string[], atPrompt: {} as Record<string, boolean> }));

vi.mock("./agentScreen", () => ({ screenRows: () => tab.rows }));
vi.mock("../store/terminalCommands", () => ({ useTerminalCommands: { getState: () => ({ atPrompt: tab.atPrompt }) } }));

const { useCommandPanel } = await import("./useCommandPanel");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const RULE = "─".repeat(40);
const INPUT = ["⏺ ok", RULE, "❯ ", RULE, "  auto mode on"];
const NAMED_INPUT = ["⏺ ok", `${"─".repeat(20)} my-session ─`, "❯ ", RULE, "  auto mode on"];
const PANEL = ["⏺ ok", "  Rewind", "", "  ❯ (current)", "  Esc to cancel"];

const sent = (text: string, more: Partial<PendingPrompt> = {}): PendingPrompt => ({ id: text, text, at: 0, queued: false, ...more });

let root: Root;
let pending: PendingPrompt[];

function Probe({ first }: { first: PendingPrompt[] }) {
  const [list, setList] = useState(first);
  pending = list;
  useCommandPanel("term", list, setList, "claude");
  return null;
}

const show = (...first: PendingPrompt[]) => act(() => root.render(<Probe first={first} />));
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(tab, { rows: INPUT, atPrompt: {} });
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

describe("useCommandPanel", () => {
  it("tells a command's panel is up, and that it's over once it's closed", () => {
    show(sent("/rewind"));
    pass(3000);
    expect(pending).toEqual([sent("/rewind")]);
    tab.rows = PANEL;
    pass(3000);
    expect(pending).toEqual([sent("/rewind", { panel: true })]);
    tab.rows = NAMED_INPUT;
    pass(1000);
    expect(pending).toEqual([]);
  });

  it("doesn't take a screen caught as it's redrawn for a panel", () => {
    show(sent("/rewind"));
    tab.rows = ["⏺ ok"];
    pass(700);
    tab.rows = INPUT;
    pass(3000);
    expect(pending).toEqual([sent("/rewind")]);
  });

  it("knows a command that quit the agent went through", () => {
    show(sent("/exit"));
    Object.assign(tab, { rows: ["$ "], atPrompt: { term: true } });
    pass(1000);
    expect(pending).toEqual([]);
  });

  it("leaves a message alone", () => {
    show(sent("Ship it"));
    tab.rows = PANEL;
    pass(3000);
    expect(pending).toEqual([sent("Ship it")]);
  });
});
