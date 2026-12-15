// @vitest-environment happy-dom
import { act, StrictMode, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PersistedPaneNode } from "../../terminals";

const h = vi.hoisted(() => ({
  stopTerminal: vi.fn((_id: string) => Promise.resolve()),
  reify: vi.fn(),
  inject: vi.fn(),
  unsaved: vi.fn(async (_project: string, _session: string) => false),
  unclaimed: vi.fn(async (_project: string): Promise<string[]> => []),
  saved: null as PersistedPaneNode | null,
  persist: vi.fn(),
  hold: vi.fn(),
}));

vi.mock("../../../bridge/commands", () => ({
  StopTerminal: h.stopTerminal,
  ClaudeConversationUnsaved: h.unsaved,
  UnclaimedTerminals: h.unclaimed,
}));
vi.mock("../../mirror", () => ({
  IS_MIRROR_WINDOW: false,
  onMirrorTree: vi.fn(() => () => {}),
  requestMirrorTree: vi.fn(),
}));
vi.mock("../../terminals", () => ({
  getProjectTerminals: () => ({ panes: h.saved }),
  rememberLostSessions: vi.fn(() => Promise.resolve()),
  collectPersistedTabs: vi.fn(() => []),
}));
vi.mock("./persistedTree", () => ({
  reifyTreeWithFreshPtys: h.reify,
  legacyEntriesToTree: () => null,
}));

import { rememberPageTabs } from "../../pageTabs";
import { makeBrowser, makePaneLeaf, makeTerminal, type PaneNode, type TerminalInstance } from "../../paneTree";
import { takeRelaunchNotice } from "../../peer/relaunchNotices";
import { useSessionRestore } from "./useSessionRestore";

const PEER_PROJECT = "peer-a1b2c3d4-demo";

// Stands in for reifyTreeWithFreshPtys: reports every tab as launched by this
// restore, and the listed ones as standing in for a terminal the host lost.
function restoresAs(tabs: TerminalInstance[], replaced: string[] = []) {
  h.reify.mockImplementation(
    async (
      _node: PersistedPaneNode,
      _project: string,
      startedIds: string[],
      _dropped: unknown[],
      _discarded: unknown[],
      replacedIds: string[],
    ): Promise<PaneNode> => {
      startedIds.push(...tabs.map((t) => t.id));
      replacedIds.push(...replaced);
      return makePaneLeaf("pane-1", tabs);
    },
  );
}

function Harness({ projectName }: { projectName: string }) {
  const [, setTree] = useState<PaneNode | null>(null);
  const [, setFocusedPaneId] = useState<string | null>(null);
  const treeRef = useRef<PaneNode | null>(null);
  const focusedRef = useRef<string | null>(null);
  const onCountRef = useRef<((count: number) => void) | undefined>(undefined);
  const restoreSettled = useRef<Promise<void>>(Promise.resolve());
  const scheduleCmdInject = h.inject;
  useSessionRestore({
    projectName,
    treeRef,
    focusedRef,
    onCountRef,
    restoreSettled,
    setTree,
    setFocusedPaneId,
    applyTree: vi.fn(),
    persist: h.persist,
    holdPersistedPanes: h.hold,
    scheduleCmdInject,
  });
  return null;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  h.stopTerminal.mockClear();
  h.reify.mockReset();
  h.inject.mockClear();
  h.unsaved.mockClear();
  h.unclaimed.mockReset().mockResolvedValue([]);
  h.persist.mockClear();
  h.hold.mockClear();
  sessionStorage.clear();
  h.saved = { kind: "leaf", activeTabIdx: 0, tabs: [{ label: "Terminal" }] };
});

afterEach(() => {
  container.remove();
});

// Each tab's command goes into its own terminal, in no particular order.
const sorted = (calls: unknown[][]) => [...calls].sort((a, b) => String(a[0]).localeCompare(String(b[0])));

async function mountAndRestore(projectName: string) {
  await act(async () => {
    root.render(<Harness projectName={projectName} />);
  });
}

describe("useSessionRestore cleanup", () => {
  it("stops the local terminals it launched when the project unmounts", async () => {
    restoresAs([makeTerminal("demo-1", "Terminal"), makeTerminal("demo-2", "Server")]);
    await mountAndRestore("demo");

    act(() => root.unmount());

    expect(h.stopTerminal.mock.calls.map(([id]) => id)).toEqual(["demo-1", "demo-2"]);
  });

  // The host keeps a peer terminal running while this project is off screen, the
  // same as every other peer terminal. Stopping it here killed agents on the host
  // whenever the view unmounted with the peer still connected.
  it("leaves the peer terminals it launched running on the host", async () => {
    restoresAs([makeTerminal("peer-a1b2c3d4-demo-4", "Agent")]);
    await mountAndRestore(PEER_PROJECT);

    act(() => root.unmount());

    expect(h.stopTerminal).not.toHaveBeenCalled();
  });

  // Nothing ever showed these, so nothing else will ever stop them.
  it("still stops peer terminals from a restore that lands after unmount", async () => {
    let finish!: () => void;
    const landed = new Promise<void>((resolve) => (finish = resolve));
    h.reify.mockImplementation(async (_n: unknown, _p: unknown, startedIds: string[]) => {
      startedIds.push("peer-a1b2c3d4-demo-4");
      await landed;
      return makePaneLeaf("pane-1", [makeTerminal("peer-a1b2c3d4-demo-4", "Agent")]);
    });
    await mountAndRestore(PEER_PROJECT);

    act(() => root.unmount());
    expect(h.stopTerminal).not.toHaveBeenCalled();
    await act(async () => finish());

    expect(h.stopTerminal).toHaveBeenCalledWith("peer-a1b2c3d4-demo-4");
  });
});

describe("useSessionRestore kept terminals", () => {
  // Taken back from the terminal host rather than launched: stopped with the
  // view like the rest, and never handed their launch command again.
  it("stops the kept terminals it took back when the project unmounts, and types nothing into them", async () => {
    h.reify.mockImplementation(
      async (_n: unknown, _p: unknown, startedIds: string[], _d: unknown, _x: unknown, _r: unknown, keptIds: string[]) => {
        startedIds.push("demo-2");
        keptIds.push("demo-1");
        return makePaneLeaf("pane-1", [
          makeTerminal("demo-1", "Claude", { resumeCmd: "claude --resume a" }),
          makeTerminal("demo-2", "Shell", { startCmd: "tail -f log" }),
        ]);
      },
    );
    await mountAndRestore("demo");
    expect(h.inject.mock.calls).toEqual([["demo-2", "tail -f log"]]);

    act(() => root.unmount());

    expect(h.stopTerminal.mock.calls.map(([id]) => id).sort()).toEqual(["demo-1", "demo-2"]);
  });

  // StrictMode's first mount, cleaned up at once, took the kept terminals back
  // and then stopped them, killing every live tab across a reload.
  it("takes the kept terminals back once under StrictMode and leaves them running", async () => {
    h.reify.mockImplementation(
      async (_n: unknown, _p: unknown, _s: string[], _d: unknown, _x: unknown, _r: unknown, keptIds: string[]) => {
        keptIds.push("demo-1");
        return makePaneLeaf("pane-1", [makeTerminal("demo-1", "Claude")]);
      },
    );
    await act(async () => {
      root.render(
        <StrictMode>
          <Harness projectName="demo" />
        </StrictMode>,
      );
    });

    expect(h.reify).toHaveBeenCalledTimes(1);
    expect(h.stopTerminal).not.toHaveBeenCalled();
    act(() => root.unmount());
    expect(h.stopTerminal).toHaveBeenCalledWith("demo-1");
  });

  it("claims the kept terminals of a project with no saved tree once under StrictMode", async () => {
    h.saved = null;
    h.unclaimed.mockResolvedValue(["demo-9"]);
    await act(async () => {
      root.render(
        <StrictMode>
          <Harness projectName="demo" />
        </StrictMode>,
      );
    });

    expect(h.unclaimed).toHaveBeenCalledTimes(1);
    expect(h.stopTerminal).not.toHaveBeenCalled();
    act(() => root.unmount());
  });

  it("stops the kept terminals of a restore whose view goes before it lands", async () => {
    let finish!: () => void;
    h.reify.mockImplementation(
      async (_n: unknown, _p: unknown, _s: string[], _d: unknown, _x: unknown, _r: unknown, keptIds: string[]) => {
        keptIds.push("demo-1");
        await new Promise<void>((resolve) => (finish = resolve));
        return makePaneLeaf("pane-1", [makeTerminal("demo-1", "Claude")]);
      },
    );
    await mountAndRestore("demo");

    act(() => root.unmount());
    await act(async () => finish());

    expect(h.stopTerminal).toHaveBeenCalledWith("demo-1");
  });

  it("gives a tab to a kept terminal no saved tab came back for", async () => {
    restoresAs([makeTerminal("demo-1", "Terminal")]);
    h.unclaimed.mockResolvedValue(["demo-9"]);
    await mountAndRestore("demo");

    expect(h.unclaimed).toHaveBeenCalledWith("demo");
    act(() => root.unmount());
    expect(h.stopTerminal.mock.calls.map(([id]) => id).sort()).toEqual(["demo-1", "demo-9"]);
  });

  // A tab a peer opened here comes back by its own id: the host's copy of it is
  // the same terminal, not one more to give a tab and stop with the view.
  it("gives no second tab to a terminal a peer opened here, and leaves it running", async () => {
    h.reify.mockImplementation(async () => makePaneLeaf("pane-1", [makeTerminal("demo-4", "Shell")]));
    h.unclaimed.mockResolvedValue(["demo-4"]);
    await mountAndRestore("demo");

    act(() => root.unmount());
    expect(h.stopTerminal).not.toHaveBeenCalled();
  });

  it("stops the kept terminals it gave tabs to when there was no saved tree", async () => {
    h.saved = null;
    h.unclaimed.mockResolvedValue(["demo-9"]);
    await mountAndRestore("demo");
    expect(h.reify).not.toHaveBeenCalled();

    act(() => root.unmount());

    expect(h.stopTerminal.mock.calls.map(([id]) => id)).toEqual(["demo-9"]);
  });
});

describe("useSessionRestore page tabs", () => {
  const browser = makeBrowser("browser-1");

  it("hands a reload's page tabs to the restore with the saved ones", async () => {
    rememberPageTabs("demo", makePaneLeaf("pane-0", [makeTerminal("demo-1", "Terminal"), browser], 1));
    restoresAs([makeTerminal("demo-1", "Terminal"), browser]);
    await mountAndRestore("demo");
    expect(h.reify.mock.calls[0][0].tabs).toEqual([{ label: "Terminal" }, { label: "Browser", page: browser }]);
    act(() => root.unmount());
  });

  it("restores a project that had only page tabs and nothing saved", async () => {
    h.saved = null;
    rememberPageTabs("demo", makePaneLeaf("pane-0", [browser]));
    h.reify.mockImplementation(async () => makePaneLeaf("pane-1", [browser]));
    await mountAndRestore("demo");
    expect(h.reify).toHaveBeenCalledTimes(1);
    expect(h.persist).toHaveBeenCalledTimes(1);
    expect(h.hold).not.toHaveBeenCalled();
    act(() => root.unmount());
  });

  // The page tab alone makes a tree, and saving it would erase the terminals.
  it("keeps the saved terminals on disk when only page tabs came back", async () => {
    h.reify.mockImplementation(async (_n: unknown, _p: unknown, _s: string[], dropped: unknown[]) => {
      dropped.push({ label: "Claude", resumeCmd: "claude --resume a" });
      return makePaneLeaf("pane-1", [browser]);
    });
    await mountAndRestore("demo");
    expect(h.hold).toHaveBeenCalledTimes(1);
    expect(h.persist).not.toHaveBeenCalled();
    act(() => root.unmount());
  });
});

describe("useSessionRestore relaunch notices", () => {
  it("queues a notice for each tab that got a new terminal in place of a lost one", async () => {
    restoresAs(
      [
        makeTerminal("peer-a1b2c3d4-demo-7", "Agent", { resumeCmd: "claude --resume abc" }),
        makeTerminal("peer-a1b2c3d4-demo-8", "Shell"),
        makeTerminal("peer-a1b2c3d4-demo-9", "Untouched"),
      ],
      ["peer-a1b2c3d4-demo-7", "peer-a1b2c3d4-demo-8"],
    );
    await mountAndRestore(PEER_PROJECT);

    expect(takeRelaunchNotice("peer-a1b2c3d4-demo-7")).toMatch(/resuming it\]$/);
    expect(takeRelaunchNotice("peer-a1b2c3d4-demo-8")).toMatch(/this is a new shell\]$/);
    expect(takeRelaunchNotice("peer-a1b2c3d4-demo-9")).toBeUndefined();
    act(() => root.unmount());
  });

  // A notice left behind would greet some later terminal that happens to get the
  // same id.
  it("drops notices no pane took once the project unmounts", async () => {
    restoresAs([makeTerminal("peer-a1b2c3d4-demo-7", "Agent")], ["peer-a1b2c3d4-demo-7"]);
    await mountAndRestore(PEER_PROJECT);

    act(() => root.unmount());

    expect(takeRelaunchNotice("peer-a1b2c3d4-demo-7")).toBeUndefined();
  });
});

describe("useSessionRestore relaunch commands", () => {
  it("brings back a running agent but not one the user quit", async () => {
    restoresAs([
      makeTerminal("pty-running", "Claude", { resumeCmd: "claude --resume a" }),
      makeTerminal("pty-quit", "Claude", { resumeCmd: "claude --resume b", agentEnded: true }),
      makeTerminal("pty-quit-action", "Ask", { startCmd: "claude", agentEnded: true }),
      makeTerminal("pty-tail", "Tail", { startCmd: "tail -f log" }),
    ]);
    await mountAndRestore("demo");
    expect(sorted(h.inject.mock.calls)).toEqual([
      ["pty-running", "claude --resume a"],
      ["pty-tail", "tail -f log"],
    ]);
  });

  // Claude Code saves a conversation only after its first message: resuming one
  // it never saved fails and leaves the tab at its shell.
  it("starts a Claude tab whose conversation was never saved anew, with its options", async () => {
    h.unsaved.mockImplementation(async (_project, session) => session === "fresh");
    restoresAs([
      makeTerminal("pty-saved", "Claude", { resumeCmd: "claude --resume kept --permission-mode auto" }),
      makeTerminal("pty-unsaved", "Claude", { resumeCmd: "claude --resume fresh --permission-mode auto" }),
    ]);
    await mountAndRestore("demo");
    expect(h.unsaved.mock.calls).toEqual([
      ["demo", "kept"],
      ["demo", "fresh"],
    ]);
    expect(sorted(h.inject.mock.calls)).toEqual([
      ["pty-saved", "claude --resume kept --permission-mode auto"],
      ["pty-unsaved", "claude --permission-mode auto"],
    ]);
  });
});
