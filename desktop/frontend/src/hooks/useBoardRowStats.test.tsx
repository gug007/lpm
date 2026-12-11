// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const asked = vi.hoisted(() => [] as string[]);
const git = vi.hoisted(() => ({ takes: 0 }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./useRowStatsPoller", () => ({
  checkRowStats: async (root: string, sinceBranch: boolean) => {
    asked.push(sinceBranch ? `${root} since branch` : root);
    if (git.takes) await new Promise((r) => setTimeout(r, git.takes));
  },
}));
const layout = vi.hoisted(() => ({ value: {} as unknown }));
vi.mock("./useSidebarRowLayout", () => ({ useRowFetchLayout: () => layout.value }));

import type { AgentState } from "../agentStatus";
import type { BoardCard } from "../boardModel";
import { cardView, normalizeCardLayout } from "../boardCardLayout";
import { normalizeRowLayout, presetLines } from "../sidebarRowLayout";
import { useBoardRowStats } from "./useBoardRowStats";

const card = (root: string, key: string, state: AgentState, isRemote = false) =>
  ({ project: { name: root, root, isRemote }, agent: { key, state } }) as unknown as BoardCard;

let root: Root;

const compact = cardView(normalizeCardLayout(null), normalizeRowLayout(null)).row;
const namesOnly = cardView(normalizeCardLayout({ lines: [{ left: ["task"], right: [] }] }), normalizeRowLayout(null)).row;

function Probe({ cards, row }: { cards: BoardCard[]; row: typeof compact }) {
  useBoardRowStats(cards, row);
  return null;
}

async function show(cards: BoardCard[], row = compact) {
  await act(async () => root.render(<Probe cards={cards} row={row} />));
  await act(() => vi.advanceTimersByTimeAsync(1));
}

const taken = () => asked.splice(0);

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  vi.useFakeTimers();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  layout.value = normalizeRowLayout(null);
  git.takes = 0;
  taken();
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  setHidden(false);
  vi.useRealTimers();
});

describe("the board's line counts", () => {
  it("are read once per checkout on opening, then once a minute", async () => {
    await show([card("/a", "1", "working"), card("/a", "2", "done"), card("/b", "3", "working"), card("/ssh", "4", "working", true)]);
    expect(taken()).toEqual(["/a", "/b"]);
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(taken()).toEqual(["/a", "/b"]);
  });

  it("are read again for the one checkout whose agent finished", async () => {
    await show([card("/a", "1", "working"), card("/b", "2", "working")]);
    taken();
    await show([card("/a", "1", "done"), card("/b", "2", "working")]);
    expect(taken()).toEqual(["/a"]);
  });

  it("aren't read again for cards that only changed places", async () => {
    await show([card("/a", "1", "done"), card("/a", "2", "done")]);
    taken();
    await show([card("/a", "2", "done"), card("/a", "1", "done")]);
    expect(taken()).toEqual([]);
  });

  it("are read one checkout at a time", async () => {
    await show([]);
    git.takes = 100;
    await show([card("/a", "1", "working"), card("/b", "2", "working")]);
    expect(taken()).toEqual(["/a"]);
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(taken()).toEqual(["/b"]);
  });

  it("wait for the window to be back on screen", async () => {
    await show([card("/a", "1", "working")]);
    taken();
    setHidden(true);
    await show([card("/a", "1", "done")]);
    expect(taken()).toEqual([]);
    await act(async () => setHidden(false));
    expect(taken()).toEqual(["/a"]);
  });

  it("leave the rounds to the sidebar when its rows show git details", async () => {
    layout.value = normalizeRowLayout({ lines: presetLines("two"), changesSince: "branch", version: 2, linkNames: false });
    await show([card("/a", "1", "working")]);
    await act(() => vi.advanceTimersByTimeAsync(120_000));
    expect(taken()).toEqual([]);
    await show([card("/a", "1", "done")]);
    expect(taken()).toEqual(["/a since branch"]);
  });

  it("aren't read while the cards show no git details", async () => {
    await show([card("/a", "1", "working")], namesOnly);
    await act(() => vi.advanceTimersByTimeAsync(120_000));
    await show([card("/a", "1", "done")], namesOnly);
    expect(taken()).toEqual([]);
  });
});
