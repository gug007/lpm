// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { RefObject } from "react";
import {
  makePaneLeaf,
  makeTerminal,
  type PaneNode,
} from "../../paneTree";

const commandMocks = vi.hoisted(() => ({
  AgentSessionTitle: vi.fn(),
  AgentForkTitle: vi.fn(),
}));

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
vi.mock("../../mirror", () => ({ IS_MIRROR_WINDOW: false }));
vi.mock("../../../bridge/commands", () => ({
  AgentSessionTitle: commandMocks.AgentSessionTitle,
  AgentForkTitle: commandMocks.AgentForkTitle,
}));

import { useAppStore } from "../../store/app";
import type { ProjectInfo } from "../../types";
import {
  sessionTitlePollKey,
  titleLookupsEnabled,
  useAgentSessionTitles,
} from "./useAgentSessionTitles";

interface HarnessProps {
  tree: PaneNode | null;
  treeRef: RefObject<PaneNode | null>;
  applyTree: (next: PaneNode | null) => void;
  enabled?: boolean;
  projectName?: string;
}

function Harness({
  tree,
  treeRef,
  applyTree,
  enabled,
  projectName = "project",
}: HarnessProps) {
  useAgentSessionTitles({
    projectName,
    tree,
    treeRef,
    applyTree,
    enabled,
  });
  return null;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  commandMocks.AgentSessionTitle.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllTimers();
  vi.useRealTimers();
});

async function renderHarness(props: HarnessProps) {
  await act(async () => {
    root.render(createElement(Harness, props));
    await Promise.resolve();
  });
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function claudeTree(sessionId = "session-1") {
  return makePaneLeaf("pane", [
    makeTerminal("term-1", "Claude", {
      agentSession: { provider: "claude", sessionId },
    }),
  ]);
}

describe("sessionTitlePollKey", () => {
  it("tracks live session changes and manual overrides, not fetched titles", () => {
    const first = claudeTree();
    const withTitle = makePaneLeaf("pane", [
      {
        ...first.tabs[0],
        sessionTitle: "Conversation",
        sessionTitleId: "session-1",
        sessionTitleSource: "vendor",
      },
    ]);
    const manual = makePaneLeaf("pane", [
      { ...withTitle.tabs[0], sessionTitleSource: "manual" },
    ]);

    expect(sessionTitlePollKey(withTitle)).toBe(sessionTitlePollKey(first));
    expect(sessionTitlePollKey(manual)).not.toBe(sessionTitlePollKey(first));
  });
});

describe("titleLookupsEnabled", () => {
  it.each([
    ["this Mac's project on screen", true, true, true, true],
    ["this Mac's project off screen", true, true, false, true],
    ["an older host's project on screen", false, true, true, true],
    ["an older host's project off screen", false, true, false, false],
    ["a host that titles its own tabs", false, false, true, false],
    ["an SSH project", false, false, true, false],
  ])("%s", (_case, localSessions, titlesHere, visible, expected) => {
    expect(titleLookupsEnabled({ localSessions, titlesHere, visible })).toBe(expected);
  });
});

describe("useAgentSessionTitles", () => {
  it("does no lookup or polling while disabled", async () => {
    const tree = claudeTree();
    const treeRef = { current: tree };

    await renderHarness({
      tree,
      treeRef,
      applyTree: vi.fn(),
      enabled: false,
    });
    await vi.advanceTimersByTimeAsync(60000);

    expect(commandMocks.AgentSessionTitle).not.toHaveBeenCalled();
  });

  it("does not schedule work without a session or for a manual title", async () => {
    const plain = makePaneLeaf("pane", [makeTerminal("term-1", "Terminal")]);
    const manual = makePaneLeaf("pane", [
      makeTerminal("term-2", "Mine", {
        agentSession: { provider: "claude", sessionId: "session-2" },
        sessionTitleSource: "manual",
      }),
    ]);
    const tree = {
      kind: "split" as const,
      direction: "row" as const,
      ratio: 0.5,
      a: plain,
      b: manual,
    };

    await renderHarness({
      tree,
      treeRef: { current: tree },
      applyTree: vi.fn(),
    });
    await vi.advanceTimersByTimeAsync(60000);

    expect(commandMocks.AgentSessionTitle).not.toHaveBeenCalled();
  });

  it("retries pending metadata quickly, then applies a vendor title", async () => {
    commandMocks.AgentSessionTitle
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(" Fix terminal links ");
    const tree = claudeTree();
    const treeRef: RefObject<PaneNode | null> = { current: tree };
    const applyTree = vi.fn((next: PaneNode | null) => {
      treeRef.current = next;
    });

    await renderHarness({ tree, treeRef, applyTree });
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(2);
    expect(applyTree).toHaveBeenCalledTimes(1);
    const tab =
      treeRef.current?.kind === "leaf" ? treeRef.current.tabs[0] : null;
    expect(tab?.sessionTitle).toBe("Fix terminal links");
    expect(tab?.sessionTitleId).toBe("session-1");
    expect(tab?.sessionTitleSource).toBe("vendor");
  });

  it("does not re-derive a restored title on mount", async () => {
    commandMocks.AgentSessionTitle.mockResolvedValue("Conversation");
    const restored = makePaneLeaf("pane", [
      makeTerminal("term-1", "Claude", {
        agentSession: { provider: "claude", sessionId: "session-1" },
        sessionTitle: "Conversation",
        sessionTitleId: "session-1",
        sessionTitleSource: "vendor",
      }),
    ]);

    await renderHarness({
      tree: restored,
      treeRef: { current: restored },
      applyTree: vi.fn(),
    });
    expect(commandMocks.AgentSessionTitle).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(15000);
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(1);
  });

  it("backs off while no title is published", async () => {
    commandMocks.AgentSessionTitle.mockResolvedValue(null);
    const tree = claudeTree();

    await renderHarness({
      tree,
      treeRef: { current: tree },
      applyTree: vi.fn(),
    });
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(2000);
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(4999);
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(3);

    await vi.advanceTimersByTimeAsync(14999);
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(4);

    await vi.advanceTimersByTimeAsync(14999);
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(1);
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(5);
  });

  it("keeps a titled tab on the refresh cadence beside one that never gets a title", async () => {
    commandMocks.AgentSessionTitle.mockImplementation(
      async (_project: string, _provider: string, sessionId: string) =>
        sessionId === "titled" ? "Conversation" : null,
    );
    const tree = makePaneLeaf("pane", [
      makeTerminal("term-1", "Claude", {
        agentSession: { provider: "claude", sessionId: "titled" },
      }),
      makeTerminal("term-2", "Claude 2", {
        agentSession: { provider: "claude", sessionId: "never-prompted" },
      }),
    ]);
    const treeRef: RefObject<PaneNode | null> = { current: tree };
    const applyTree = (next: PaneNode | null) => {
      treeRef.current = next;
    };
    const titledLookups = () =>
      commandMocks.AgentSessionTitle.mock.calls.filter(
        ([, , sessionId]) => sessionId === "titled",
      ).length;

    await renderHarness({ tree, treeRef, applyTree });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000 + 5000 + 15000);
    });
    const settled = titledLookups();

    await vi.advanceTimersByTimeAsync(15000);
    expect(titledLookups()).toBe(settled + 1);
    await vi.advanceTimersByTimeAsync(15000);
    expect(titledLookups()).toBe(settled + 2);
  });

  it("returns to the fast cadence once a title lands", async () => {
    commandMocks.AgentSessionTitle.mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValue("Conversation");
    const tree = claudeTree();
    const treeRef: RefObject<PaneNode | null> = { current: tree };
    const applyTree = (next: PaneNode | null) => {
      treeRef.current = next;
    };

    await renderHarness({ tree, treeRef, applyTree });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(3);

    // The title landed on the third poll, so the next pending stretch starts
    // from the fast cadence again instead of the decayed one.
    const titled =
      treeRef.current?.kind === "leaf" ? treeRef.current.tabs[0] : null;
    expect(titled?.sessionTitle).toBe("Conversation");

    await vi.advanceTimersByTimeAsync(15000);
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(4);
  });

  it("uses the slower refresh cadence after a title resolves", async () => {
    commandMocks.AgentSessionTitle.mockResolvedValue("Conversation");
    const tree = claudeTree();
    const treeRef: RefObject<PaneNode | null> = { current: tree };
    const applyTree = (next: PaneNode | null) => {
      treeRef.current = next;
    };

    await renderHarness({ tree, treeRef, applyTree });
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(14999);
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(2);
  });

  it("names a fork as soon as its agent is asked something", async () => {
    commandMocks.AgentSessionTitle.mockResolvedValue("Shared");
    commandMocks.AgentForkTitle.mockResolvedValue(null);
    const at = { provider: "claude" as const, sessionId: "s" };
    const tree = makePaneLeaf("pane", [
      makeTerminal("term-1", "Claude", {
        agentSession: at,
        sessionTitle: "Shared",
        sessionTitleId: "s",
        sessionTitleSource: "vendor",
        forkOf: { label: "Shared", at: 1, n: 1 },
      }),
    ]);
    const treeRef = { current: tree as PaneNode | null };
    const applyTree = vi.fn((next: PaneNode | null) => {
      treeRef.current = next;
    });
    await renderHarness({ tree, treeRef, applyTree });
    expect(commandMocks.AgentForkTitle).not.toHaveBeenCalled();

    commandMocks.AgentForkTitle.mockResolvedValue("Use shorter examples");
    const statusEntries = [{ key: "claude_code_s", value: "Running", priority: 0, timestamp: 2, paneID: "term-1" }];
    await act(async () => useAppStore.setState({ projects: [{ name: "project", statusEntries } as unknown as ProjectInfo] }));
    await flush();
    await flush();
    const [named] = (applyTree.mock.lastCall![0] as ReturnType<typeof claudeTree>).tabs;
    expect(named).toMatchObject({ sessionTitle: "Use shorter examples", forkOf: { asked: { session: "s", over: "Shared" } } });
    useAppStore.setState({ projects: [] });
  });

  it("stops retrying a repeatedly failing unsupported lookup", async () => {
    commandMocks.AgentSessionTitle.mockRejectedValue(
      new Error("agent session titles are unsupported"),
    );
    const tree = claudeTree();

    await renderHarness({
      tree,
      treeRef: { current: tree },
      applyTree: vi.fn(),
    });
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(2000);
    await vi.advanceTimersByTimeAsync(5000);
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(3);

    await vi.advanceTimersByTimeAsync(60000);
    expect(commandMocks.AgentSessionTitle).toHaveBeenCalledTimes(3);
  });

  it("does not let an old session lookup overwrite a replacement session", async () => {
    let resolveOld!: (title: string) => void;
    commandMocks.AgentSessionTitle
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            resolveOld = resolve;
          }),
      )
      .mockResolvedValueOnce("New conversation");
    const oldTree = claudeTree("old-session");
    const treeRef: RefObject<PaneNode | null> = { current: oldTree };
    const applyTree = vi.fn((next: PaneNode | null) => {
      treeRef.current = next;
    });

    await renderHarness({ tree: oldTree, treeRef, applyTree });
    const newTree = claudeTree("new-session");
    treeRef.current = newTree;
    await renderHarness({ tree: newTree, treeRef, applyTree });
    await flush();

    resolveOld("Old conversation");
    await flush();

    const tab =
      treeRef.current?.kind === "leaf" ? treeRef.current.tabs[0] : null;
    expect(tab?.agentSession?.sessionId).toBe("new-session");
    expect(tab?.sessionTitle).toBe("New conversation");
    expect(tab?.sessionTitleId).toBe("new-session");
  });
});
