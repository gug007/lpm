// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  mirror: false,
  listeners: new Map<string, Set<(payload: unknown) => void>>(),
  sent: [] as { event: string; closed?: { label: string }[] }[],
}));
vi.mock("../../../bridge/commands", () => ({ LoadTerminals: vi.fn(), SaveTerminals: vi.fn(async () => {}) }));
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: (event: string, cb: (payload: unknown) => void) => {
    const listening = h.listeners.get(event) ?? new Set();
    h.listeners.set(event, listening.add(cb));
    return () => void listening.delete(cb);
  },
  EventsEmit: (event: string, payload: object) => {
    h.sent.push({ event, ...JSON.parse(JSON.stringify(payload)) });
    h.listeners.get(event)?.forEach((cb) => cb(payload));
  },
}));
vi.mock("../../mirror", async (original) => {
  const real = await original<typeof import("../../mirror")>();
  return Object.defineProperty({ ...real }, "IS_MIRROR_WINDOW", { enumerable: true, get: () => h.mirror });
});
vi.mock("../../store/app", async () => {
  const { create } = await import("zustand");
  return { useAppStore: create(() => ({ detached: new Set(["web"]) })) };
});

import { closedSessions } from "../../closedSessions";
import { broadcastMirrorClosed, requestMirrorTree } from "../../mirror";
import { makeTerminal, type PaneNode } from "../../paneTree";
import { registerPendingClose, takePendingClose } from "../../pendingClose";
import { appendHistoryEntry, getProjectTerminals, saveProjectTerminals, updateProjectTerminalsCache } from "../../terminals";
import { useMirrorOwner } from "./useMirrorOwner";
import { useSessionRestore } from "./useSessionRestore";

let root: Root;
const treeRef: { current: PaneNode | null } = { current: null };
const focusedRef: { current: string | null } = { current: null };

function MainWindow() {
  useMirrorOwner({ projectName: "web", tree: null, focusedPaneId: null, treeRef, focusedRef, forwardable: {} });
  return null;
}

function PoppedOutWindow() {
  useSessionRestore({
    projectName: "web",
    treeRef,
    focusedRef,
    onCountRef: { current: undefined },
    restoreSettled: { current: Promise.resolve() },
    setTree: vi.fn(),
    setFocusedPaneId: vi.fn(),
    applyTree: vi.fn(),
    persist: vi.fn(),
    holdPersistedPanes: vi.fn(),
    scheduleCmdInject: vi.fn(),
  });
  return null;
}

const entry = (label: string) => ({ label, resumeCmd: `claude --resume ${label}`, closedAt: 1 });
const lists = () => h.sent.flatMap((m) => (m.closed ? [m.closed.map((c) => c.label)] : []));
const settle = () => act(async () => {});
const hold = () =>
  registerPendingClose({
    tab: makeTerminal("t", "Checkout work", { resumeCmd: "claude --resume a" }),
    paneId: "p",
    tabIdx: 0,
    projectName: "web",
    toastId: "x",
    finalized: false,
    undo: () => {},
  });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  h.sent = [];
  h.listeners.clear();
  h.mirror = false;
  updateProjectTerminalsCache("web", { detailView: "terminal", history: [entry("Old")] });
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  takePendingClose("t");
});

it("sends a popped-out window the closed chats as it opens and whenever they change", async () => {
  act(() => root.render(<MainWindow />));
  hold();
  await settle();
  expect(lists()).toEqual([]);

  requestMirrorTree("web");
  expect(lists()).toEqual([["Checkout work", "Old"]]);

  takePendingClose("t");
  await settle();
  expect(lists().at(-1)).toEqual(["Old"]);

  hold();
  await settle();
  h.sent = [];
  takePendingClose("t");
  void saveProjectTerminals("web", appendHistoryEntry(getProjectTerminals("web"), entry("Checkout work")));
  await settle();
  expect(lists()).toEqual([["Checkout work", "Old"]]);

  void saveProjectTerminals("web", { ...getProjectTerminals("web"), activeTab: "other" });
  await settle();
  expect(lists()).toHaveLength(1);
});

it("lists in the popped-out window what the main one sent", () => {
  h.mirror = true;
  act(() => root.render(<PoppedOutWindow />));
  act(() => broadcastMirrorClosed("web", [entry("Checkout work"), entry("Old")]));
  act(() => broadcastMirrorClosed("api", [entry("Another project's")]));
  expect(closedSessions("web").map((c) => c.label)).toEqual(["Checkout work", "Old"]);
});
