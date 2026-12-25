// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  calls: [] as unknown[][],
  answer: (_pick: unknown) => {},
  sent: vi.fn(async (_project: string, _pick: unknown, _chosen: string | null) => ({ target: { label: "" }, pictured: true })),
}));
vi.mock("../../../bridge/commands", () => ({
  PickInBrowser: (...args: unknown[]) => {
    h.calls.push(["pick", ...args]);
    return new Promise((resolve) => (h.answer = resolve));
  },
  CancelBrowserPick: async (id: string) => {
    h.calls.push(["cancel", id]);
    h.answer(null);
  },
  NameBrowserPick: async (...args: unknown[]) => void h.calls.push(["name", ...args]),
  StepBrowserPick: async (...args: unknown[]) => void h.calls.push(["step", ...args]),
  LoadSettings: async () => ({}),
  SaveSettings: async () => {},
}));
vi.mock("./sendPickToAgent", () => ({ sendPickToAgent: h.sent }));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn(), warning: vi.fn() } }));
vi.mock("../../store/app", () => ({ useAppStore: { getState: () => ({ focusProjectTerminal: vi.fn() }) } }));

import { useComposerStore } from "../../store/composer";
import { useTerminalTargets, type TerminalTargetInfo } from "../../store/terminalTargets";
import { PickButton } from "./PickButton";
import { usePickInBrowser } from "./usePickInBrowser";

const tab = (id: string, label: string, agent = ""): TerminalTargetInfo => ({ id, label, emoji: "", historyKey: id, agent });
const claude = tab("t1", "Claude", "claude");
const codex = tab("t2", "Codex", "codex");
const shell = tab("t3", "Terminal 1");

let container: HTMLDivElement;
let root: Root;

function Toolbar({ shown = true }: { shown?: boolean }) {
  return <PickButton pick={usePickInBrowser("b1", "shop", shown)} disabled={false} className="" />;
}

const render = (shown = true) => act(async () => root.render(<Toolbar shown={shown} />));
const open = (...tabs: TerminalTargetInfo[]) =>
  act(async () => useTerminalTargets.getState().setProjectTargets("shop", tabs));
const lastSeen = (id: string) => act(async () => useComposerStore.setState({ recent: { shop: id } }));
const button = (label: RegExp) =>
  [...container.querySelectorAll("button")].find((b) => label.test(b.getAttribute("aria-label") ?? b.textContent ?? ""));
const press = (el: HTMLElement | undefined) => act(async () => el!.click());
const key = (name: string, target: EventTarget = document.body) => {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
  act(() => void target.dispatchEvent(event));
  return event;
};
const start = () => press(button(/^Pick an element/));
const chooser = () => button(/choose another agent$/);
const calls = (name: string) => h.calls.filter(([n]) => n === name).map(([, ...args]) => args);

beforeEach(async () => {
  h.calls.length = 0;
  h.sent.mockClear();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await open(claude, codex, shell);
  await lastSeen("t2");
  await render();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("PickButton while picking", () => {
  it("names the agent a mention would go to, on the button and the page", async () => {
    expect(container.textContent).toBe("");
    await start();
    expect(chooser()!.textContent).toBe("To Codex");
    expect(calls("pick")).toEqual([["b1", "Codex"]]);
    expect(calls("name")).toEqual([]);
  });

  it("offers the other open agents, for this pick only", async () => {
    await start();
    await press(chooser());
    const rows = [...container.querySelectorAll('[role="menuitemradio"]')];
    expect(rows.map((r) => [r.textContent, r.getAttribute("aria-checked")])).toEqual([["Claude", "false"], ["Codex", "true"]]);
    await press(rows[0] as HTMLElement);
    expect(container.querySelector('[role="menu"]')).toBeNull();
    expect(chooser()!.textContent).toBe("To Claude");
    expect(calls("name")).toEqual([["b1", "Claude Code"]]);

    const pick = { kind: "element" };
    await act(async () => h.answer(pick));
    expect(h.sent).toHaveBeenCalledWith("shop", pick, "t1");
    await start();
    expect(chooser()!.textContent).toBe("To Codex");
  });

  it("stays right as tabs open, close and are renamed", async () => {
    await start();
    await press(chooser());
    await press(container.querySelector<HTMLElement>('[role="menuitemradio"]')!);
    await open(codex, shell);
    expect(container.textContent).toBe("To Codex");
    expect(chooser()).toBeUndefined();
    await open({ ...codex, label: "Fix the cart" }, shell, tab("t4", "Gemini", "gemini"));
    expect(chooser()!.textContent).toBe("To Fix the cart");
    expect(calls("name")).toEqual([["b1", "Claude Code"], ["b1", "Codex"]]);
  });

  it("never tells the page a tab's own name", async () => {
    await open({ ...codex, label: "Fix billing for Acme" }, claude, { ...shell, label: "acme-prod" });
    await start();
    expect(chooser()!.textContent).toBe("To Fix billing for Acme");
    expect(calls("pick")).toEqual([["b1", "Codex"]]);
    await act(async () => h.answer(null));
    await lastSeen("t3");
    await start();
    expect(chooser()!.textContent).toBe("To acme-prod");
    expect(calls("pick")[1]).toEqual(["b1", "the terminal"]);
  });

  it("names a plain terminal when that's where it goes, and offers the agent", async () => {
    await lastSeen("t3");
    await open(codex, shell);
    await start();
    expect(chooser()!.textContent).toBe("To Terminal 1");
    await press(chooser());
    expect([...container.querySelectorAll('[role="menuitemradio"]')].map((r) => r.textContent)).toEqual(["Terminal 1", "Codex"]);
  });

  it("passes the arrows on to the page, but not ones meant for a field or a menu", async () => {
    key("ArrowUp");
    expect(calls("step")).toEqual([]);
    await start();
    expect(key("ArrowUp").defaultPrevented).toBe(true);
    key("ArrowDown");
    const field = container.appendChild(document.createElement("textarea"));
    key("ArrowUp", field);
    await press(chooser());
    key("ArrowDown");
    expect(calls("step")).toEqual([["b1", true], ["b1", false]]);
  });

  it("leaves Esc to its open menu, then stops on the next", async () => {
    await start();
    await press(chooser());
    key("Escape");
    expect(container.querySelector('[role="menu"]')).toBeNull();
    expect(calls("cancel")).toEqual([]);
    await act(async () => void key("Escape"));
    expect(calls("cancel")).toEqual([["b1"]]);
    expect(button(/^Pick an element/)).toBeDefined();
  });

  it("ends when the page goes out of view, but not under its own menu", async () => {
    vi.useFakeTimers();
    await start();
    await press(chooser());
    await render(false);
    act(() => vi.advanceTimersByTime(5_000));
    expect(calls("cancel")).toEqual([]);
    await press(chooser());
    await render(true);
    act(() => vi.advanceTimersByTime(5_000));
    expect(calls("cancel")).toEqual([]);
    await render(false);
    await act(async () => void vi.advanceTimersByTime(5_000));
    expect(calls("cancel")).toEqual([["b1"]]);
  });
});
