// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  calls: [] as unknown[][],
  answer: (_pick: unknown) => {},
  count: (_p: { id: string; count: number }) => {},
  sent: vi.fn(async (_project: string, _picks: unknown[], _to: { id: string }) => ({ unpictured: 0 })),
  starts: [] as unknown[],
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
  SendBrowserPick: async (...args: unknown[]) => void h.calls.push(["send", ...args]),
  LoadSettings: async () => ({}),
  SaveSettings: async () => {},
}));
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: (name: string, fn: typeof h.count) => {
    if (name === "browser-pick-count") h.count = fn;
    return () => {};
  },
}));
vi.mock("./sendPickToAgent", () => ({ sendPicksToAgent: h.sent }));
vi.mock("./usePickStarts", () => ({ usePickStarts: (_project: string, wanted: boolean) => (wanted ? h.starts : NONE) }));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn(), warning: vi.fn() } }));
vi.mock("../../store/app", () => ({ useAppStore: { getState: () => ({ focusProjectTerminal: vi.fn() }) } }));

import { useComposerStore } from "../../store/composer";
import { useTerminalTargets, type TerminalTargetInfo } from "../../store/terminalTargets";
import { PickButton } from "./PickButton";
import { usePickInBrowser } from "./usePickInBrowser";

const NONE: unknown[] = [];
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
  h.starts = [];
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

    const picks = [{ kind: "element" }];
    await act(async () => h.answer(picks));
    expect(h.sent).toHaveBeenCalledWith("shop", picks, expect.objectContaining({ id: "t1", tab: claude }));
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

describe("PickButton with no tab open", () => {
  const option = (id: string, label: string, agent: string) => ({ id, label, agent });

  beforeEach(async () => {
    h.starts = [option("codex", "Codex", "codex"), option("claude-review", "Claude review", "claude")];
    await open();
  });

  it("names the agent it starts, on the button and the page, and lists the rest", async () => {
    await start();
    expect(chooser()!.textContent).toBe("To a new Codex tab");
    expect(calls("pick")).toEqual([["b1", "a new Codex tab"]]);
    await press(chooser());
    const rows = [...container.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    expect(rows.map((r) => [r.textContent, r.getAttribute("aria-checked")])).toEqual([["Codex", "true"], ["Claude review", "false"]]);
    await press(rows[1]);
    expect(chooser()!.textContent).toBe("To a new Claude review tab");
    expect(calls("name")).toEqual([["b1", "a new Claude tab"]]);
    const picks = [{ kind: "element" }];
    await act(async () => h.answer(picks));
    expect(h.sent).toHaveBeenCalledWith("shop", picks, expect.objectContaining({ start: h.starts[1] }));
  });

  it("goes to a tab that opens meanwhile", async () => {
    await start();
    await open(claude);
    expect(container.textContent).toBe("To Claude");
    expect(calls("name")).toEqual([["b1", "Claude Code"]]);
  });
});

describe("PickButton for several", () => {
  const counted = (count: number, id = "b1") => act(async () => h.count({ id, count }));
  const sender = () => button(/^Send /);

  it("counts them, and sends them from the button", async () => {
    await start();
    await counted(3, "b2");
    expect(sender()).toBeUndefined();
    await counted(2);
    expect(sender()!.textContent).toBe("Send 2 to Codex");
    expect(chooser()).toBeDefined();
    await press(sender());
    expect(calls("send")).toEqual([["b1"]]);
    expect(calls("cancel")).toEqual([]);
    const picks = [{ kind: "element" }, { kind: "area" }];
    await act(async () => h.answer(picks));
    expect(h.sent).toHaveBeenCalledWith("shop", picks, expect.objectContaining({ id: "t2" }));
    await start();
    expect(sender()).toBeUndefined();
  });

  it("sends them on Enter, once there are any", async () => {
    await start();
    expect(key("Enter").defaultPrevented).toBe(false);
    await counted(1);
    expect(key("Enter").defaultPrevented).toBe(true);
    expect(calls("send")).toEqual([["b1"]]);
    await counted(0);
    key("Enter");
    expect(calls("send")).toHaveLength(1);
  });

  it("drops them on Esc", async () => {
    await start();
    await counted(2);
    await act(async () => void key("Escape"));
    expect(calls("cancel")).toEqual([["b1"]]);
    expect(h.sent).not.toHaveBeenCalled();
  });
});
