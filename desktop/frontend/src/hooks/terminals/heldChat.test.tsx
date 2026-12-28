// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({
  StartTerminal: vi.fn(async () => "new"),
  StartTerminalForRestore: vi.fn(async () => "new"),
  StopTerminal: vi.fn(async (_id: string) => {}),
  ClearPaneStatus: vi.fn(async () => {}),
  HoldPaneStatus: vi.fn(async () => {}),
  ReleasePaneStatus: vi.fn(async () => {}),
  LoadTerminals: vi.fn(async () => ({})),
  SaveTerminals: vi.fn(async () => {}),
}));
const held = vi.hoisted(() => ({
  toasts: [] as { toastId: string; onUndo: () => void; onFinalize: () => void }[],
  dead: new Set<string>(),
}));
vi.mock("../../../bridge/commands", () => bridge);
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
vi.mock("../../mirror", () => ({ IS_MIRROR_WINDOW: false }));
vi.mock("../../sendLater/closeout", () => ({ onTerminalsClosed: vi.fn() }));
vi.mock("../../components/InteractivePane", () => ({
  disposeInteractivePaneSession: vi.fn(),
  isInteractivePaneSessionDead: (id: string) => held.dead.has(id),
}));
vi.mock("../../components/UndoCloseToast", () => ({
  showUndoCloseToast: (shown: (typeof held.toasts)[number]) => held.toasts.push(shown),
}));
// A dismissed toast reports its close, as the real one does.
vi.mock("../../notifications/toast", () => ({
  toast: Object.assign(vi.fn(), {
    error: vi.fn(),
    dismiss: (id: string) => {
      const gone = held.toasts.filter((t) => t.toastId === id);
      held.toasts = held.toasts.filter((t) => t.toastId !== id);
      gone.forEach((t) => t.onFinalize());
    },
  }),
}));
vi.mock("../../projectStatusEntries", () => ({
  projectStatusEntries: () => [],
  knownStatusEntries: () => [],
  refreshStatusEntries: async () => {},
  scheduledPanesOf: () => new Set(),
}));

import { closedSessions } from "../../closedSessions";
import { findPane, makePaneLeaf, makeTerminal, type PaneNode } from "../../paneTree";
import { isPendingClose } from "../../pendingClose";
import { getProjectTerminals, updateProjectTerminalsCache } from "../../terminals";
import { useCloseIdleTabs } from "./useCloseIdleTabs";
import { useTabClose } from "./useTabClose";
import { useTabCreation } from "./useTabCreation";

let root: Root;
let close: ReturnType<typeof useTabClose>;
let closeIdle: ReturnType<typeof useCloseIdleTabs>;
let resume: ReturnType<typeof useTabCreation>["resumeFromHistory"];
const treeRef: { current: PaneNode | null } = { current: null };
const focusedRef: { current: string | null } = { current: null };
const restoreSettled = { current: Promise.resolve() };
const applyTree = (next: PaneNode | null, focus?: string | null) => {
  treeRef.current = next;
  if (focus !== undefined) focusedRef.current = focus;
};

const claude = (id: string, label: string) =>
  makeTerminal(id, label, { resumeCmd: `claude --resume ${id} --model opus`, sessionTitleSource: "manual" });
const original: PaneNode = {
  kind: "split",
  direction: "row",
  ratio: 0.4,
  a: makePaneLeaf("p1", [claude("a", "Checkout work"), makeTerminal("sh", "Shell"), claude("b", "Fix login")], 1),
  b: makePaneLeaf("p2", [claude("c", "Docs"), claude("d", "Release")], 0),
};
// As an agent's own store lists the chat: no name of the user's, no options.
const pick = (id: string) => ({ label: "Claude", resumeCmd: `claude --resume ${id}`, closedAt: 1 });
const shownIn = (paneId: string) => {
  const pane = findPane(treeRef.current!, paneId)!;
  return pane.tabs[pane.activeTabIdx]?.id;
};
const names = () => closedSessions("web").map((entry) => entry.label);

function Harness() {
  const shared = { projectName: "web", treeRef, focusedRef, applyTree, forward: vi.fn() };
  close = useTabClose({ ...shared, getPane: () => null });
  closeIdle = useCloseIdleTabs({ ...shared, restoreSettled, endTabs: close.endTabs });
  const schedule = { scheduleCmdInject: vi.fn(), scheduleSeedInject: vi.fn(), scheduleTypedInject: vi.fn() };
  resume = useTabCreation({ ...shared, ...schedule, restoreSettled }).resumeFromHistory;
  return null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.values(bridge).forEach((fn) => fn.mockClear());
  held.toasts = [];
  held.dead.clear();
  updateProjectTerminalsCache("web", { detailView: "terminal" });
  treeRef.current = original;
  focusedRef.current = "p1";
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness />));
});

afterEach(() => {
  close.finalizePendingClosesForProject();
  act(() => root.unmount());
});

function expectNoSecondAgent() {
  expect(bridge.StartTerminal).not.toHaveBeenCalled();
  expect(bridge.StopTerminal).not.toHaveBeenCalled();
  expect(held.toasts).toEqual([]);
}

describe("picking the chat of a tab that Undo still holds", () => {
  it("brings the closed tab back in its place and shows it", async () => {
    close.closeTerminal("p1", 0);
    expect(names()).toEqual(["Checkout work"]);
    focusedRef.current = "p2";
    await resume(pick("a"));
    expect(findPane(treeRef.current!, "p1")!.tabs).toEqual((original.a as { tabs: unknown }).tabs);
    expect(shownIn("p1")).toBe("a");
    expect(focusedRef.current).toBe("p1");
    expect(names()).toEqual([]);
    expectNoSecondAgent();
  });

  it("brings back the only tab of a project", async () => {
    treeRef.current = makePaneLeaf("p1", [claude("a", "Checkout work")]);
    close.closeTerminal("p1", 0);
    expect(treeRef.current).toBeNull();
    await resume(closedSessions("web")[0]);
    expect(treeRef.current).toMatchObject({ kind: "leaf", tabs: [{ id: "a", label: "Checkout work" }] });
    expectNoSecondAgent();
  });

  it("brings a closed pane back whole, on the picked tab", async () => {
    close.closePane("p2");
    expect(names()).toEqual(["Release", "Docs"]);
    await resume(pick("d"));
    expect(treeRef.current).toEqual({ ...original, b: { ...original.b, activeTabIdx: 1 } });
    expect(focusedRef.current).toBe("p2");
    expect(names()).toEqual([]);
    expectNoSecondAgent();
  });

  it("brings back tabs closed together, on the picked one", async () => {
    close.closeOtherTerminals("p1", 1);
    await resume(pick("b"));
    expect(findPane(treeRef.current!, "p1")!.tabs.map((t) => t.id)).toEqual(["a", "sh", "b"]);
    expect(shownIn("p1")).toBe("b");
    expectNoSecondAgent();

    await closeIdle(["a", "c", "d"]);
    expect(findPane(treeRef.current!, "p2")).toBeNull();
    await resume(pick("d"));
    expect(shownIn("p2")).toBe("d");
    expect(focusedRef.current).toBe("p2");
    expectNoSecondAgent();
  });

  it("leaves other tabs closed since alone, beside the same tab too", async () => {
    treeRef.current = makePaneLeaf("p1", [makeTerminal("sh", "Shell"), claude("a", "Checkout work")]);
    close.closeOtherTerminals("p1", 0);
    treeRef.current = makePaneLeaf("p1", [makeTerminal("sh", "Shell"), claude("b", "Fix login")]);
    close.closeOtherTerminals("p1", 0);
    await resume(pick("a"));
    expect(findPane(treeRef.current!, "p1")!.tabs.map((t) => t.id)).toEqual(["sh", "a"]);
    expect(bridge.StopTerminal).not.toHaveBeenCalled();
    expect(isPendingClose("b")).toBe(true);
    held.toasts[0].onFinalize();
    expect(bridge.StopTerminal.mock.calls).toEqual([["b"]]);
  });

  it("leaves the tabs in view for a phone that picks it", async () => {
    close.closeTerminal("p1", 0);
    focusedRef.current = "p2";
    await resume(pick("a"), true);
    expect(findPane(treeRef.current!, "p1")!.tabs.map((t) => t.id)).toEqual(["a", "sh", "b"]);
    expect([shownIn("p1"), focusedRef.current]).toEqual(["sh", "p2"]);
    expectNoSecondAgent();
  });

  it("finds a chat lpm knows only by its command", async () => {
    const aider = { resumeCmd: "aider --restore-chat-history" };
    treeRef.current = makePaneLeaf("p1", [makeTerminal("sh", "Shell"), makeTerminal("x", "Aider", aider)]);
    close.closeTerminal("p1", 1);
    await resume({ label: "Aider", ...aider, closedAt: 1 });
    expect(shownIn("p1")).toBe("x");
    expectNoSecondAgent();
  });
});

describe("picking any other chat", () => {
  it("starts it in a new tab, and leaves a held close alone", async () => {
    close.closeTerminal("p1", 0);
    await resume(pick("other"));
    expect(bridge.StartTerminal).toHaveBeenCalledTimes(1);
    expect(shownIn("p1")).toBe("new");
    expect(held.toasts).toHaveLength(1);
    expect(names()).toEqual(["Checkout work"]);
  });

  it("starts the chat again when the closed tab's agent was quit, or its terminal ended", async () => {
    treeRef.current = makePaneLeaf("p1", [
      makeTerminal("sh", "Shell"),
      { ...claude("a", "Checkout work"), agentEnded: true },
      claude("b", "Fix login"),
    ]);
    close.closeTerminal("p1", 1);
    await resume(pick("a"));
    expect(bridge.StartTerminal).toHaveBeenCalledTimes(1);
    expect(shownIn("p1")).toBe("new");

    close.closeTerminal("p1", 1);
    held.dead.add("b");
    await resume(pick("b"));
    expect(bridge.StartTerminal).toHaveBeenCalledTimes(2);
    expect(held.toasts).toHaveLength(2);
  });

  it("starts the chat again once its close is final", async () => {
    close.closeTerminal("p1", 0);
    held.toasts[0].onFinalize();
    expect(bridge.StopTerminal).toHaveBeenCalledWith("a");
    const [entry] = getProjectTerminals("web").history!;
    expect(entry.label).toBe("Checkout work");
    await resume(entry);
    expect(bridge.StartTerminal).toHaveBeenCalledTimes(1);
    expect(shownIn("p1")).toBe("new");
    expect(names()).toEqual([]);
  });
});
