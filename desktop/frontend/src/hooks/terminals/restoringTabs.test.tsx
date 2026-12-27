// @vitest-environment happy-dom
import { act, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PersistedPaneNode } from "../../terminals";

const h = vi.hoisted(() => ({
  saved: null as PersistedPaneNode | null,
  start: [] as { resolve: (id: string) => void }[],
}));

vi.mock("../../../bridge/commands", () => ({
  StopTerminal: () => Promise.resolve(),
  AdoptTerminal: () => Promise.resolve(false),
  TerminalExists: () => Promise.resolve(false),
  UnclaimedTerminals: () => Promise.resolve([]),
  StartTerminalForRestore: () => Promise.resolve("unused"),
  StartTerminalWithCwdEnv: () => Promise.resolve("unused"),
  StartTerminal: () => new Promise<string>((resolve) => h.start.push({ resolve })),
}));
vi.mock("../../mirror", () => ({ IS_MIRROR_WINDOW: false, onMirrorTree: () => () => {}, requestMirrorTree: () => {} }));
vi.mock("../../terminals", async (original) => ({
  ...(await original<typeof import("../../terminals")>()),
  getProjectTerminals: () => ({ panes: h.saved, focusedPanePath: [1] }),
  rememberLostSessions: () => Promise.resolve(),
}));

import type { PaneNode } from "../../paneTree";
import { collectTerminals, makeBrowser } from "../../paneTree";
import { restoringTabsOf, type RestoringTabs } from "./restoringTabs";
import { useSessionRestore } from "./useSessionRestore";

const split: PersistedPaneNode = {
  kind: "split",
  direction: "row",
  ratio: 0.5,
  a: { kind: "leaf", activeTabIdx: 0, tabs: [{ label: "Terminal 1" }, { label: "Run Tests", emoji: "🧪" }] },
  b: { kind: "leaf", activeTabIdx: 0, tabs: [{ label: "Terminal 2" }] },
};

describe("restoringTabsOf", () => {
  it("names every saved tab in order, with its icon, and the one last in front", () => {
    const { tabs, activeId, ready } = restoringTabsOf(split, [1])!;
    expect(tabs.map((t) => t.label)).toEqual(["Terminal 1", "Run Tests", "Terminal 2"]);
    expect(tabs[1].emoji).toBe("🧪");
    expect(activeId).toBe(tabs[2].id);
    expect(ready.size).toBe(0);
  });

  it("has nothing to show for a project with no saved tabs", () => {
    expect(restoringTabsOf(null)).toBeNull();
    expect(restoringTabsOf({ kind: "leaf", tabs: [], activeServiceName: "web" })).toBeNull();
  });

  it("counts a page as back, since no terminal has to start for it", () => {
    const tree: PersistedPaneNode = {
      kind: "leaf",
      activeTabIdx: 1,
      tabs: [{ label: "Terminal 1" }, { label: "Browser", page: makeBrowser("browser-1") }],
    };
    const { tabs, activeId, ready } = restoringTabsOf(tree)!;
    expect([...ready]).toEqual([tabs[1].id]);
    expect(activeId).toBe(tabs[1].id);
    expect(tabs[1].kind).toBe("browser");
  });
});

describe("useSessionRestore", () => {
  let root: Root;
  let seen: { restoring: RestoringTabs | null; tree: PaneNode | null };

  function Harness() {
    const [tree, setTree] = useState<PaneNode | null>(null);
    const [, setFocusedPaneId] = useState<string | null>(null);
    const restoring = useSessionRestore({
      projectName: "demo",
      treeRef: useRef<PaneNode | null>(null),
      focusedRef: useRef<string | null>(null),
      onCountRef: useRef<((count: number) => void) | undefined>(undefined),
      restoreSettled: useRef<Promise<void>>(Promise.resolve()),
      setTree,
      setFocusedPaneId,
      applyTree: () => {},
      persist: () => {},
      holdPersistedPanes: () => {},
      scheduleCmdInject: h.start.push as never,
    });
    seen = { restoring, tree };
    return null;
  }

  beforeEach(() => {
    h.saved = split;
    h.start = [];
    root = createRoot(document.createElement("div"));
  });
  afterEach(() => act(() => root.unmount()));

  it("lights each tab as its terminal comes back, and hands over to the real ones", async () => {
    await act(async () => root.render(<Harness />));
    expect(seen.tree).toBeNull();
    expect(seen.restoring?.tabs).toHaveLength(3);
    expect(seen.restoring?.ready.size).toBe(0);

    await act(async () => h.start[2].resolve("demo-3"));
    expect([...seen.restoring!.ready]).toEqual([seen.restoring!.tabs[2].id]);

    await act(async () => {
      h.start[0].resolve("demo-1");
      h.start[1].resolve("demo-2");
    });
    expect(seen.restoring).toBeNull();
    expect(collectTerminals(seen.tree!).map((t) => t.label)).toEqual(["Terminal 1", "Run Tests", "Terminal 2"]);
  });
});
