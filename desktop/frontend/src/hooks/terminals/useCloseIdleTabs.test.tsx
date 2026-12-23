// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({
  StopTerminal: vi.fn(async (_id: string) => {}),
  ClearPaneStatus: vi.fn(async () => {}),
  HoldPaneStatus: vi.fn(async () => {}),
  ReleasePaneStatus: vi.fn(async () => {}),
  LoadTerminals: vi.fn(async () => ({})),
  SaveTerminals: vi.fn(async () => {}),
}));
const held = vi.hoisted(() => ({
  entries: [] as { paneID: string; value: string; key: string }[] | null,
  unsent: new Set<string>(),
  scheduled: new Set<string>(),
  toast: vi.fn(),
}));
vi.mock("../../../bridge/commands", () => bridge);
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../mirror", () => ({ IS_MIRROR_WINDOW: false }));
vi.mock("../../sendLater/closeout", () => ({ onTerminalsClosed: vi.fn() }));
vi.mock("../../components/InteractivePane", () => ({ disposeInteractivePaneSession: vi.fn() }));
vi.mock("../../components/UndoCloseToast", () => ({ showUndoCloseToast: held.toast }));
vi.mock("../../projectStatusEntries", () => ({
  projectStatusEntries: () => held.entries ?? [],
  knownStatusEntries: () => held.entries,
  refreshStatusEntries: async () => {},
  scheduledPanesOf: () => held.scheduled,
}));
vi.mock("../../store/composerDrafts", () => ({
  forgetComposerDraft: vi.fn(),
  hasComposerText: (id: string) => held.unsent.has(id),
}));

import { makePaneLeaf, makeTerminal, type PaneNode } from "../../paneTree";
import { isPendingClose } from "../../pendingClose";
import { useSendLater, type ScheduledPrompt } from "../../store/sendLater";
import { useCloseIdleTabs } from "./useCloseIdleTabs";
import { useTabClose } from "./useTabClose";

let root: Root;
let closeIdle: ReturnType<typeof useCloseIdleTabs>;
const treeRef: { current: PaneNode | null } = { current: null };
const focusedRef: { current: string | null } = { current: "p1" };
const restoreSettled = { current: Promise.resolve() };
const applyTree = vi.fn((next: PaneNode | null, focus?: string | null) => {
  treeRef.current = next;
  if (focus !== undefined) focusedRef.current = focus;
});

const original: PaneNode = {
  kind: "split",
  direction: "row",
  ratio: 0.4,
  a: makePaneLeaf(
    "p1",
    [
      makeTerminal("t1", "One", { startCmd: "claude" }),
      makeTerminal("t2", "Shell"),
      makeTerminal("t3", "Three", { startCmd: "claude" }),
      makeTerminal("t4", "Pinned", { startCmd: "claude", pinned: true }),
    ],
    2,
  ),
  b: makePaneLeaf("p2", [makeTerminal("t5", "Five", { startCmd: "codex" })]),
};

function Harness() {
  const shared = { projectName: "web", treeRef, focusedRef, applyTree, forward: vi.fn() };
  const { endTabs } = useTabClose({ ...shared, getPane: () => null });
  closeIdle = useCloseIdleTabs({ ...shared, restoreSettled, endTabs });
  return null;
}

const stopped = () => bridge.StopTerminal.mock.calls.map(([id]) => id);
const lastToast = () =>
  held.toast.mock.calls.at(-1)![0] as { title: string; detail?: string; onUndo: () => void; onFinalize: () => void };

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.values(bridge).forEach((fn) => fn.mockClear());
  held.toast.mockClear();
  held.entries = [];
  held.unsent.clear();
  held.scheduled.clear();
  useSendLater.setState({ items: [] });
  applyTree.mockClear();
  focusedRef.current = "p1";
  treeRef.current = original;
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness />));
});

afterEach(() => act(() => root.unmount()));

describe("closing idle agents", () => {
  it("takes them out behind one toast and stops them once it ends", async () => {
    await closeIdle(["t1", "t3", "t5"]);
    expect(treeRef.current).toMatchObject({ id: "p1", tabs: [{ id: "t2" }, { id: "t4" }] });
    expect(held.toast).toHaveBeenCalledTimes(1);
    expect(lastToast().title).toBe("3 idle agents closed");
    expect(isPendingClose("t5")).toBe(true);
    expect(stopped()).toEqual([]);

    lastToast().onFinalize();
    lastToast().onUndo();
    expect(stopped()).toEqual(["t1", "t3", "t5"]);
    expect(isPendingClose("t5")).toBe(false);
  });

  it("puts every tab and pane back where it was on Undo", async () => {
    await closeIdle(["t1", "t3", "t5"]);
    lastToast().onUndo();
    lastToast().onFinalize();
    expect(treeRef.current).toEqual(original);
    expect(bridge.ReleasePaneStatus).toHaveBeenCalledTimes(3);
    expect(stopped()).toEqual([]);
  });

  it("keeps one that has started working, a pinned one and one with unsent text", async () => {
    held.entries = [{ paneID: "t1", value: "Running", key: "claude_code_a" }];
    held.unsent.add("t3");
    await closeIdle(["t1", "t3", "t4", "t5"]);
    expect(lastToast()).toMatchObject({ title: "Idle agent closed", detail: "1 kept" });
    expect(isPendingClose("t5")).toBe(true);
    expect(["t1", "t3", "t4"].some(isPendingClose)).toBe(false);
    lastToast().onFinalize();
  });

  it("keeps one with a prompt scheduled to be sent to it", async () => {
    const tab = makeTerminal("t1", "One", { startCmd: "claude", historyKey: "k1" });
    const other = makeTerminal("t5", "Five", { startCmd: "codex", historyKey: "k5" });
    treeRef.current = makePaneLeaf("p1", [tab, other]);
    const later = (projectName: string, historyKey: string) => ({ id: historyKey, projectName, historyKey }) as ScheduledPrompt;
    useSendLater.setState({ items: [later("web", "k1"), later("another", "k5")] });
    await closeIdle(["t1", "t5"]);
    expect(lastToast()).toMatchObject({ title: "Idle agent closed", detail: "1 kept" });
    expect(treeRef.current).toMatchObject({ tabs: [{ id: "t1" }] });
    lastToast().onFinalize();
  });

  it("keeps one that has scheduled something since", async () => {
    held.scheduled.add("t1");
    await closeIdle(["t1", "t5"]);
    expect(lastToast().title).toBe("Idle agent closed");
    expect([isPendingClose("t1"), isPendingClose("t5")]).toEqual([false, true]);
    lastToast().onFinalize();
  });

  it("closes nothing when what the agents do isn't known", async () => {
    held.entries = null;
    await closeIdle(["t1", "t5"]);
    expect(applyTree).not.toHaveBeenCalled();
    expect(held.toast).not.toHaveBeenCalled();
  });

  it("leaves no pane when they were all there was, and brings it back", async () => {
    const only = makePaneLeaf("p1", [makeTerminal("t1", "One", { startCmd: "claude" })]);
    treeRef.current = only;
    await closeIdle(["t1"]);
    expect(treeRef.current).toBeNull();
    lastToast().onUndo();
    expect(applyTree).toHaveBeenLastCalledWith(only, "p1");
  });
});
