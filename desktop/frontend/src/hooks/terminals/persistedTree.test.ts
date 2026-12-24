import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  startTerminal: vi.fn(),
  startForRestore: vi.fn(),
  terminalExists: vi.fn(),
  adoptTerminal: vi.fn(),
  listProjectTerminals: vi.fn(),
}));

vi.mock(
  "../../../bridge/commands",
  () =>
    new Proxy(
      {},
      {
        has: () => true,
        get: (_t, prop) => {
          if (prop === "then") return undefined;
          if (prop === "StartTerminal") return h.startTerminal;
          if (prop === "StartTerminalForRestore") return h.startForRestore;
          if (prop === "TerminalExists") return h.terminalExists;
          if (prop === "AdoptTerminal") return h.adoptTerminal;
          if (prop === "ListProjectTerminals") return h.listProjectTerminals;
          return vi.fn();
        },
      },
    ),
);

import { reifyTreeWithFreshPtys, treeToPersisted } from "./persistedTree";
import { type PersistedPaneNode, type PersistedTab } from "../../terminals";
import {
  collectTerminals,
  terminalDisplayLabel,
  type PaneLeaf,
  type PaneNode,
} from "../../paneTree";

const leaf = (tabs: PersistedTab[], activeTabIdx = 0): PersistedPaneNode => ({
  kind: "leaf",
  tabs,
  activeTabIdx,
});

const asLeaf = (node: PaneNode | null): PaneLeaf => {
  if (!node || node.kind !== "leaf") throw new Error("expected a leaf pane");
  return node;
};

describe("reifyTreeWithFreshPtys", () => {
  beforeEach(() => {
    h.startTerminal.mockReset();
    h.startForRestore.mockReset();
    h.terminalExists.mockReset();
    h.terminalExists.mockResolvedValue(false);
    h.adoptTerminal.mockReset();
    h.adoptTerminal.mockResolvedValue(false);
    h.listProjectTerminals.mockReset();
    h.listProjectTerminals.mockResolvedValue([]);
  });

  // The terminal host kept it running while lpm was closed: the tab takes it
  // back, agent and all, and its pane replays what it missed.
  it("takes back a terminal the host kept, instead of relaunching it", async () => {
    h.adoptTerminal.mockResolvedValue(true);
    const started: string[] = [];
    const tab = { label: "Claude", keptId: "demo-41", resumeCmd: "claude --resume a" };

    const pane = asLeaf(await reifyTreeWithFreshPtys(leaf([tab]), "demo", started));

    expect(h.adoptTerminal).toHaveBeenCalledWith("demo-41");
    expect(h.startTerminal).not.toHaveBeenCalled();
    expect(started).toEqual([]);
    expect(pane.tabs[0]).toMatchObject({ id: "demo-41", resumeCmd: "claude --resume a" });
    expect(pane.tabs[0].peerAdopted).toBeFalsy();
  });

  it("remembers that a kept terminal's agent reports, not a relaunched one's", async () => {
    h.adoptTerminal.mockImplementation(async (id: string) => id === "demo-41");
    h.startTerminal.mockResolvedValue("demo-50");
    const saved = treeToPersisted({
      kind: "leaf",
      id: "pane",
      activeTabIdx: 0,
      tabs: ["demo-41", "demo-42"].map((id) => ({ id, label: id, agentReports: true })),
    });

    const pane = asLeaf(await reifyTreeWithFreshPtys(saved, "demo", []));

    expect(pane.tabs.map((t) => [t.id, t.agentReports])).toEqual([["demo-41", true], ["demo-50", undefined]]);
  });

  // Nothing else says which conversation an OpenCode tab runs until its agent
  // reports again, at the next prompt.
  it("keeps the conversation a terminal's agent reported for as long as it runs", async () => {
    const agentSession = { provider: "opencode" as const, sessionId: "ses_1" };
    const saved = treeToPersisted({
      kind: "leaf",
      id: "pane",
      activeTabIdx: 0,
      tabs: [{ id: "demo-41", label: "OpenCode", resumeCmd: "opencode --session ses_1", agentSession }],
    });

    h.adoptTerminal.mockResolvedValue(true);
    const kept = asLeaf(await reifyTreeWithFreshPtys(saved, "demo", []));
    expect(kept.tabs[0].agentSession).toEqual(agentSession);

    h.adoptTerminal.mockResolvedValue(false);
    h.startTerminal.mockResolvedValue("demo-50");
    const relaunched = asLeaf(await reifyTreeWithFreshPtys(saved, "demo", []));
    expect(relaunched.tabs[0].agentSession).toBeUndefined();
  });

  it("marks a tab whose agent nothing brings back, unless its terminal was kept", async () => {
    h.adoptTerminal.mockImplementation(async (id: string) => id === "demo-41");
    h.startTerminal.mockResolvedValue("demo-50");
    const tabs = [
      { label: "Kept", keptId: "demo-41", agentReports: true },
      { label: "Gemini", keptId: "demo-42", agentReports: true },
      { label: "Shell", keptId: "demo-43" },
      { label: "Claude", keptId: "demo-44", agentReports: true, resumeCmd: "claude --resume a" },
    ];

    const pane = asLeaf(await reifyTreeWithFreshPtys(leaf(tabs), "demo", []));

    expect(pane.tabs.filter((t) => t.agentEnded).map((t) => t.label)).toEqual(["Gemini"]);
  });

  it("reports the terminals it took back, apart from those it started", async () => {
    h.adoptTerminal.mockImplementation(async (id: string) => id === "demo-41");
    h.startTerminal.mockResolvedValue("demo-50");
    const started: string[] = [];
    const kept: string[] = [];

    await reifyTreeWithFreshPtys(
      leaf([{ label: "Claude", keptId: "demo-41" }, { label: "Shell", keptId: "demo-42" }]),
      "demo",
      started,
      [],
      [],
      [],
      kept,
    );

    expect(kept).toEqual(["demo-41"]);
    expect(started).toEqual(["demo-50"]);
  });

  it("starts a tab afresh when the host no longer has its terminal", async () => {
    h.startTerminal.mockResolvedValue("demo-50");
    const started: string[] = [];

    const pane = asLeaf(
      await reifyTreeWithFreshPtys(leaf([{ label: "Shell", keptId: "demo-41" }]), "demo", started),
    );

    expect(pane.tabs[0].id).toBe("demo-50");
    expect(started).toEqual(["demo-50"]);
  });

  // A peer pty lives on the other machine and outlives our restart. Relaunching
  // it would strand the running session (agent and all) behind an empty pane.
  it("adopts a peer terminal the host still has, instead of relaunching it", async () => {
    h.terminalExists.mockResolvedValue(true);
    const started: string[] = [];

    const pane = asLeaf(
      await reifyTreeWithFreshPtys(
        leaf([{ label: "Terminal 1", id: "peer-a1b2c3d4-project-7" }]),
        "peer-a1b2c3d4-demo",
        started,
      ),
    );

    expect(pane.tabs[0].id).toBe("peer-a1b2c3d4-project-7");
    expect(h.startTerminal).not.toHaveBeenCalled();
    expect(h.startForRestore).not.toHaveBeenCalled();
    // Never queued for teardown: a failed restore must not kill a live session
    // we merely adopted.
    expect(started).toEqual([]);
  });

  it("restores the memory session a tab was working under", async () => {
    h.startTerminal.mockResolvedValue("project-1");

    const pane = asLeaf(
      await reifyTreeWithFreshPtys(
        leaf([{ label: "Agent", memory: { session: "auth-refactor" } }]),
        "demo",
        [],
      ),
    );

    expect(pane.tabs[0].memory).toEqual({ session: "auth-refactor" });
  });

  // `startedIds` is how restore knows which panes to type the launch command
  // into: an adopted terminal is already running its program, so injecting there
  // would land in a live agent's prompt.
  it("keeps an adopted terminal's launch command but leaves it out of startedIds", async () => {
    h.terminalExists.mockResolvedValue(true);
    const started: string[] = [];

    const pane = asLeaf(
      await reifyTreeWithFreshPtys(
        leaf([{ label: "Terminal 1", id: "peer-a1b2c3d4-project-7", startCmd: "claude" }]),
        "peer-a1b2c3d4-demo",
        started,
      ),
    );

    expect(pane.tabs[0].startCmd).toBe("claude");
    expect(started).not.toContain("peer-a1b2c3d4-project-7");
  });

  // A host that follows brings back the tabs this Mac opened there itself.
  it("leaves a terminal this Mac opened to a host that brings it back", async () => {
    h.terminalExists.mockResolvedValue(false);
    h.listProjectTerminals.mockResolvedValue({ terminals: [], tabs: [], run: "r", follow: true });
    const discarded: PersistedTab[] = [];

    const tree = await reifyTreeWithFreshPtys(
      leaf([{ label: "Terminal 1", id: "peer-f0f0f0f0-project-7" }]),
      "peer-f0f0f0f0-demo",
      [],
      [],
      discarded,
    );

    expect(tree).toBeNull();
    expect(discarded.map((t) => t.label)).toEqual(["Terminal 1"]);
    expect(h.startTerminal).not.toHaveBeenCalled();
  });

  it("relaunches a peer terminal the host has forgotten", async () => {
    h.terminalExists.mockResolvedValue(false);
    h.startTerminal.mockResolvedValue("pty-fresh");
    const started: string[] = [];

    const pane = asLeaf(
      await reifyTreeWithFreshPtys(
        leaf([{ label: "Terminal 1", id: "peer-a1b2c3d4-project-7" }]),
        "peer-a1b2c3d4-demo",
        started,
      ),
    );

    expect(pane.tabs[0].id).toBe("pty-fresh");
    expect(started).toEqual(["pty-fresh"]);
  });

  // The host relaunches the terminals it opened after it restarts, and the next
  // sync opens them here. Launching one from this side too ran it twice.
  it("leaves a host-opened terminal the host lost to the host", async () => {
    h.terminalExists.mockResolvedValue(false);
    h.startTerminal.mockResolvedValue("pty-fresh");
    const started: string[] = [];
    const dropped: PersistedTab[] = [];
    const discarded: PersistedTab[] = [];

    const pane = asLeaf(
      await reifyTreeWithFreshPtys(
        leaf([
          { label: "Theirs", id: "peer-a1b2c3d4-project-7", fromHost: true },
          { label: "Mine", id: "peer-a1b2c3d4-project-8" },
        ]),
        "peer-a1b2c3d4-demo",
        started,
        dropped,
        discarded,
      ),
    );

    expect(pane.tabs.map((t) => [t.label, t.id])).toEqual([["Mine", "pty-fresh"]]);
    expect(discarded.map((t) => t.label)).toEqual(["Theirs"]);
    expect(dropped).toEqual([]);
    expect(h.startTerminal).toHaveBeenCalledTimes(1);
  });

  it("adopts a host-opened terminal the host still has", async () => {
    h.terminalExists.mockResolvedValue(true);

    const pane = asLeaf(
      await reifyTreeWithFreshPtys(
        leaf([{ label: "Theirs", id: "peer-a1b2c3d4-project-7", fromHost: true }]),
        "peer-a1b2c3d4-demo",
        [],
      ),
    );

    expect(pane.tabs[0]).toMatchObject({ id: "peer-a1b2c3d4-project-7", fromHost: true });
    expect(h.startTerminal).not.toHaveBeenCalled();
  });

  // The tab comes back as a different terminal than the one it had, which is
  // worth telling the user; a tab that merely starts, or is adopted, is not.
  it("reports only the ptys that stand in for a peer terminal the host lost", async () => {
    h.terminalExists.mockImplementation((id: string) =>
      Promise.resolve(id === "peer-a1b2c3d4-project-2"),
    );
    h.startTerminal.mockResolvedValue("peer-a1b2c3d4-project-9");
    h.startForRestore.mockResolvedValue("peer-a1b2c3d4-project-10");
    const started: string[] = [];
    const replaced: string[] = [];

    const pane = asLeaf(
      await reifyTreeWithFreshPtys(
        leaf([
          { label: "Gone", id: "peer-a1b2c3d4-project-7", resumeCmd: "claude --resume abc" },
          { label: "Live", id: "peer-a1b2c3d4-project-2" },
          { label: "New", actionName: "server" },
        ]),
        "peer-a1b2c3d4-demo",
        started,
        [],
        [],
        replaced,
      ),
    );

    expect(pane.tabs.map((t) => t.id)).toEqual([
      "peer-a1b2c3d4-project-9",
      "peer-a1b2c3d4-project-2",
      "peer-a1b2c3d4-project-10",
    ]);
    expect(pane.tabs[0].resumeCmd).toBe("claude --resume abc");
    expect(replaced).toEqual(["peer-a1b2c3d4-project-9"]);
    expect(started).toEqual(["peer-a1b2c3d4-project-9", "peer-a1b2c3d4-project-10"]);
  });

  // Restore routinely runs before the peer connection is up. Answering that with
  // a fresh pty would leave the real terminal running on the host with nothing
  // attached — a stranded agent — so the check is retried instead.
  it("waits for the peer instead of relaunching, then adopts", async () => {
    vi.useFakeTimers();
    try {
      h.terminalExists
        .mockRejectedValueOnce(new Error("unknown peer"))
        .mockRejectedValueOnce(new Error("unknown peer"))
        .mockResolvedValue(true);

      const pending = reifyTreeWithFreshPtys(
        leaf([{ label: "Terminal 1", id: "peer-a1b2c3d4-project-7" }]),
        "peer-a1b2c3d4-demo",
        [],
      );
      await vi.advanceTimersByTimeAsync(2000);

      const pane = asLeaf(await pending);
      expect(pane.tabs[0].id).toBe("peer-a1b2c3d4-project-7");
      expect(h.startTerminal).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  // Once the peer answers, a host that really lost the terminal still gets a
  // fresh one — retrying only covers "couldn't ask", not "isn't there".
  it("relaunches once the peer answers that the terminal is gone", async () => {
    vi.useFakeTimers();
    try {
      h.terminalExists.mockRejectedValueOnce(new Error("unknown peer")).mockResolvedValue(false);
      h.startTerminal.mockResolvedValue("pty-fresh");

      const pending = reifyTreeWithFreshPtys(
        leaf([{ label: "Terminal 1", id: "peer-a1b2c3d4-project-7" }]),
        "peer-a1b2c3d4-demo",
        [],
      );
      await vi.advanceTimersByTimeAsync(2000);

      const pane = asLeaf(await pending);
      expect(pane.tabs[0].id).toBe("pty-fresh");
    } finally {
      vi.useRealTimers();
    }
  });

  // A peer that never comes back must still not spawn a second terminal beside a
  // possibly-live one: adopt on faith and let the attach resubscribe if it's there.
  it("adopts rather than duplicating when the peer never answers", async () => {
    vi.useFakeTimers();
    try {
      h.terminalExists.mockRejectedValue(new Error("unknown peer"));

      const pending = reifyTreeWithFreshPtys(
        leaf([{ label: "Terminal 1", id: "peer-a1b2c3d4-project-7" }]),
        "peer-a1b2c3d4-demo",
        [],
      );
      await vi.advanceTimersByTimeAsync(10000);

      const pane = asLeaf(await pending);
      expect(pane.tabs[0].id).toBe("peer-a1b2c3d4-project-7");
      expect(h.startTerminal).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  // An unmarked id on disk is a pty a peer spawned here while the project was
  // unmounted. It's still running, so relaunching would leave the peer's live
  // session with nothing attached and put a duplicate tab beside it.
  it("adopts a parked peer tab whose pty is still alive", async () => {
    h.terminalExists.mockResolvedValue(true);
    const started: string[] = [];

    const pane = asLeaf(
      await reifyTreeWithFreshPtys(
        leaf([{ label: "Terminal 1", id: "project-7" }]),
        "demo",
        started,
      ),
    );

    expect(pane.tabs[0].id).toBe("project-7");
    expect(pane.tabs[0].peerAdopted).toBe(true);
    expect(h.startTerminal).not.toHaveBeenCalled();
    expect(h.startForRestore).not.toHaveBeenCalled();
    expect(started).toEqual([]);
  });

  it("restarts a tab that continues a Claude conversation on that conversation's account", async () => {
    h.startTerminal.mockResolvedValue("pty-a");
    h.startForRestore.mockResolvedValue("pty-b");
    const sid = "0f8c2a51-6a8e-4c43-9a1e-2b7f3f5d9c10";
    await reifyTreeWithFreshPtys(
      leaf([
        { label: "Claude", resumeCmd: `claude --resume ${sid}` },
        { label: "Agent", actionName: "agent", resumeCmd: `claude --model opus --resume ${sid}` },
        { label: "Shell" },
      ]),
      "demo",
      [],
      [],
      [],
    );
    expect(h.startTerminal).toHaveBeenCalledWith("demo", sid, undefined, undefined, undefined, undefined);
    expect(h.startTerminal).toHaveBeenCalledWith("demo", undefined, undefined, undefined, undefined, undefined);
    expect(h.startForRestore).toHaveBeenCalledWith("demo", "agent", sid);
  });

  // A quit agent's tab comes back as the shell it was left as: no account pinned
  // for a conversation it no longer continues, and the mark survives.
  it("restarts a tab whose agent was quit as a plain shell that stays marked", async () => {
    h.startTerminal.mockResolvedValue("pty-a");
    h.startForRestore.mockResolvedValue("pty-b");
    const sid = "0f8c2a51-6a8e-4c43-9a1e-2b7f3f5d9c10";
    const restored = await reifyTreeWithFreshPtys(
      leaf([
        { label: "Claude", resumeCmd: `claude --resume ${sid}`, agentEnded: true },
        { label: "Agent", actionName: "agent", resumeCmd: `claude --resume ${sid}`, agentEnded: true },
      ]),
      "demo",
      [],
      [],
      [],
    );
    expect(h.startTerminal).toHaveBeenCalledWith("demo", undefined, undefined, undefined, undefined, undefined);
    expect(h.startForRestore).toHaveBeenCalledWith("demo", "agent", undefined);
    const tabs = asLeaf(restored).tabs;
    expect(tabs.map((t) => t.agentEnded)).toEqual([true, true]);
    expect(tabs[0].resumeCmd).toBe(`claude --resume ${sid}`);
  });

  // The park is bookkeeping for the peer's pty, not a request for a terminal of
  // our own. Once that pty is gone, launching a shell in its place resurrects the
  // entry as a zombie — the amplifier that turned 6 tabs into 81 on a headless host.
  it("discards a parked peer tab whose pty is gone", async () => {
    h.terminalExists.mockResolvedValue(false);
    h.startTerminal.mockResolvedValue("pty-fresh");
    const started: string[] = [];
    const dropped: PersistedTab[] = [];
    const discarded: PersistedTab[] = [];

    const pane = asLeaf(
      await reifyTreeWithFreshPtys(
        leaf([
          { label: "Parked", id: "project-7" },
          { label: "Mine", startCmd: "npm run dev" },
        ]),
        "demo",
        started,
        dropped,
        discarded,
      ),
    );

    expect(pane.tabs.map((t) => t.label)).toEqual(["Mine"]);
    expect(discarded.map((t) => t.label)).toEqual(["Parked"]);
    expect(dropped).toEqual([]);
    expect(h.startTerminal).toHaveBeenCalledTimes(1);
  });

  // A Mac that opened the tab here and left bringing it back to this one gets it
  // back in place, under its name, as a tab of ours.
  it("restores a peer-opened tab the peer left to this Mac", async () => {
    h.terminalExists.mockResolvedValue(false);
    h.startTerminal.mockResolvedValue("pty-fresh");
    const discarded: PersistedTab[] = [];

    const pane = asLeaf(
      await reifyTreeWithFreshPtys(
        leaf([
          { label: "Mine", startCmd: "npm run dev" },
          { label: "agent", id: "project-7", restoreHere: true },
        ]),
        "demo",
        [],
        [],
        discarded,
      ),
    );

    expect(pane.tabs.map((t) => [t.label, t.id])).toEqual([
      ["Mine", "pty-fresh"],
      ["agent", "pty-fresh"],
    ]);
    expect(pane.tabs[1].peerAdopted).toBeUndefined();
    expect(discarded).toEqual([]);
  });

  // "Couldn't ask" about a LOCAL id is not the peer-link race the retry loop
  // covers — the backend is right here. Treat it as gone rather than relaunching.
  it("discards a parked peer tab when the existence check throws", async () => {
    h.terminalExists.mockRejectedValue(new Error("no such terminal"));
    h.startTerminal.mockResolvedValue("pty-fresh");
    const discarded: PersistedTab[] = [];

    const tree = await reifyTreeWithFreshPtys(
      leaf([{ label: "Parked", id: "project-7" }]),
      "demo",
      [],
      [],
      discarded,
    );

    expect(tree).toBeNull();
    expect(discarded.map((t) => t.label)).toEqual(["Parked"]);
    expect(h.startTerminal).not.toHaveBeenCalled();
  });

  it("keeps the tabs that started when one fails, and reports the loss", async () => {
    h.startForRestore.mockImplementation((_project: string, action: string) =>
      action === "gone"
        ? Promise.reject(new Error("no such action"))
        : Promise.resolve(`pty-${action}`),
    );
    const started: string[] = [];
    const dropped: PersistedTab[] = [];

    const tree = await reifyTreeWithFreshPtys(
      leaf([
        {
          label: "Claude",
          sessionTitle: "Fix terminal links",
          sessionTitleId: "abc",
          sessionTitleSource: "vendor",
          actionName: "claude",
          resumeCmd: "claude --resume abc",
        },
        {
          label: "Stale",
          actionName: "gone",
          resumeCmd: "claude --resume def",
        },
        { label: "Server", actionName: "server" },
      ]),
      "proj",
      started,
      dropped,
    );

    expect(asLeaf(tree).tabs.map((t) => t.label)).toEqual(["Claude", "Server"]);
    expect(asLeaf(tree).tabs[0]).toMatchObject({
      sessionTitle: "Fix terminal links",
      sessionTitleId: "abc",
      sessionTitleSource: "vendor",
    });
    expect(started).toEqual(["pty-claude", "pty-server"]);
    expect(dropped.map((t) => t.resumeCmd)).toEqual(["claude --resume def"]);
  });

  it("keeps the active tab selected when an earlier tab drops out", async () => {
    h.startForRestore.mockImplementation((_project: string, action: string) =>
      action === "gone"
        ? Promise.reject(new Error("boom"))
        : Promise.resolve(`pty-${action}`),
    );

    const tree = await reifyTreeWithFreshPtys(
      leaf(
        [
          { label: "Stale", actionName: "gone" },
          { label: "Claude", actionName: "claude" },
        ],
        1,
      ),
      "proj",
      [],
      [],
    );

    const pane = asLeaf(tree);
    expect(pane.tabs[pane.activeTabIdx].label).toBe("Claude");
  });

  it("collapses a split to the side that survived", async () => {
    h.startForRestore.mockImplementation((_project: string, action: string) =>
      action === "gone"
        ? Promise.reject(new Error("boom"))
        : Promise.resolve(`pty-${action}`),
    );

    const tree = await reifyTreeWithFreshPtys(
      {
        kind: "split",
        direction: "row",
        ratio: 0.5,
        a: leaf([{ label: "Stale", actionName: "gone" }]),
        b: leaf([{ label: "Claude", actionName: "claude" }]),
      },
      "proj",
      [],
      [],
    );

    expect(asLeaf(tree).tabs.map((t) => t.label)).toEqual(["Claude"]);
  });

  it("returns null only when nothing could be restored", async () => {
    h.startForRestore.mockRejectedValue(new Error("boom"));
    const dropped: PersistedTab[] = [];

    const tree = await reifyTreeWithFreshPtys(
      leaf([
        {
          label: "Claude",
          actionName: "gone",
          resumeCmd: "claude --resume abc",
        },
        {
          label: "Other",
          actionName: "gone-too",
          resumeCmd: "claude --resume def",
        },
      ]),
      "proj",
      [],
      dropped,
    );

    expect(tree).toBeNull();
    expect(dropped).toHaveLength(2);
  });

  it("keeps a service-only pane whose tabs all failed", async () => {
    h.startForRestore.mockRejectedValue(new Error("boom"));

    const tree = await reifyTreeWithFreshPtys(
      {
        kind: "leaf",
        tabs: [{ label: "Claude", actionName: "gone" }],
        activeTabIdx: 0,
        activeServiceName: "web",
      },
      "proj",
      [],
      [],
    );

    const pane = asLeaf(tree);
    expect(pane.tabs).toEqual([]);
    expect(pane.activeServiceName).toBe("web");
  });

  it("restores tabs without an action through the plain-shell path", async () => {
    h.startTerminal.mockResolvedValue("pty-1");

    const tree = await reifyTreeWithFreshPtys(
      leaf([{ label: "Terminal 1", startCmd: "npm run dev" }]),
      "proj",
      [],
      [],
    );

    expect(h.startTerminal).toHaveBeenCalledWith("proj", undefined, undefined, undefined, undefined, undefined);
    expect(asLeaf(tree).tabs[0].startCmd).toBe("npm run dev");
  });

  it("seeds manual labels before disambiguating earlier vendor titles", async () => {
    h.startForRestore.mockImplementation(
      (_project: string, action: string) =>
        new Promise((resolve) =>
          setTimeout(
            () => resolve(`pty-${action}`),
            action === "vendor" ? 10 : 0,
          ),
        ),
    );

    const tree = await reifyTreeWithFreshPtys(
      {
        kind: "split",
        direction: "row",
        ratio: 0.5,
        a: leaf([
          {
            label: "Claude",
            sessionTitle: "Shared title",
            sessionTitleSource: "vendor",
            actionName: "vendor",
          },
        ]),
        b: leaf([
          {
            label: "Shared title",
            sessionTitle: "Stale vendor title",
            sessionTitleSource: "manual",
            actionName: "manual",
          },
        ]),
      },
      "proj",
      [],
      [],
    );

    expect(collectTerminals(tree!).map(terminalDisplayLabel)).toEqual([
      "Shared title 2",
      "Shared title",
    ]);
  });

  it("persists explicit session-title provenance", () => {
    const persisted = treeToPersisted({
      kind: "leaf",
      id: "pane",
      activeTabIdx: 0,
      tabs: [
        {
          id: "t1",
          label: "My tab",
          sessionTitleSource: "manual",
          resumeCmd: "claude --resume abc",
        },
      ],
    });
    expect(persisted.tabs?.[0]).toMatchObject({
      label: "My tab",
      sessionTitleSource: "manual",
    });
  });

  it("persists that a tab's agent was quit, and only then", () => {
    const persisted = treeToPersisted({
      kind: "leaf",
      id: "pane",
      activeTabIdx: 0,
      tabs: [
        { id: "t1", label: "Quit", resumeCmd: "claude --resume a", agentEnded: true },
        { id: "t2", label: "Running", resumeCmd: "claude --resume b" },
      ],
    });
    expect(persisted.tabs?.[0]).toMatchObject({ resumeCmd: "claude --resume a", agentEnded: true });
    expect(persisted.tabs?.[1].agentEnded).toBeUndefined();
  });

  // The agent resumes into the same memory session after a restart, so the
  // marker has to survive with it or the brain goes dark on a live session.
  it("persists the memory session a tab is working under", () => {
    const persisted = treeToPersisted({
      kind: "leaf",
      id: "pane",
      activeTabIdx: 0,
      tabs: [
        { id: "t1", label: "Agent", memory: { session: "auth-refactor" } },
        { id: "t2", label: "Plain" },
      ],
    });
    expect(persisted.tabs?.[0].memory).toEqual({ session: "auth-refactor" });
    expect(persisted.tabs?.[1].memory).toBeUndefined();
  });

  // The id is the one thing that makes adoption possible. A pty a peer owns —
  // on the other machine, or spawned here on the peer's behalf — keeps it as
  // `id`; our own goes in `keptId`, for the terminal host that may keep it.
  it("keeps the id of a peer-owned terminal, and a local one as kept", () => {
    const persisted = treeToPersisted({
      kind: "leaf",
      id: "pane",
      activeTabIdx: 0,
      tabs: [
        { id: "peer-a1b2c3d4-project-7", label: "Remote" },
        { id: "project-9", label: "Adopted", peerAdopted: true },
        { id: "project-7", label: "Local" },
      ],
    });
    expect(persisted.tabs?.[0].id).toBe("peer-a1b2c3d4-project-7");
    expect(persisted.tabs?.[1].id).toBe("project-9");
    expect(persisted.tabs?.[2].id).toBeUndefined();
    expect(persisted.tabs?.[2].keptId).toBe("project-7");
    expect(persisted.tabs?.[0].keptId).toBeUndefined();
    expect(persisted.tabs?.[1].keptId).toBeUndefined();
  });

  it("remembers which peer terminals the host opened", () => {
    const persisted = treeToPersisted({
      kind: "leaf",
      id: "pane",
      activeTabIdx: 0,
      tabs: [
        { id: "peer-a1b2c3d4-project-7", label: "Theirs", fromHost: true },
        { id: "peer-a1b2c3d4-project-8", label: "Mine" },
      ],
    });
    expect(persisted.tabs?.map((t) => t.fromHost)).toEqual([true, undefined]);
  });
});
