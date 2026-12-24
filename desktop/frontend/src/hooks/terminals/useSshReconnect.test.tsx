// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({
  StartTerminal: vi.fn(),
  StartTerminalForRestore: vi.fn(),
  StopTerminal: vi.fn(async () => {}),
  MovePaneStatus: vi.fn(async () => {}),
  IsTerminalRemote: vi.fn(async () => true),
}));
// How each terminal ended, for the ones that did before their tab listened.
const missed = vi.hoisted(() => ({ exits: new Map<string, number>(), outputs: new Map<string, string>() }));
const sessions = vi.hoisted(() => new Map<string, unknown>());

vi.mock("../../../bridge/commands", () => bridge);
vi.mock("../../../bridge/runtime", () => ({ EventsOn: vi.fn(() => () => {}) }));
vi.mock("../../mirror", () => ({ IS_MIRROR_WINDOW: false }));
vi.mock("../../pendingClose", () => ({ isPendingClose: () => false }));
vi.mock("../../components/InteractivePane", () => ({
  disposeInteractivePaneSession: vi.fn(),
  interactiveSessions: sessions,
}));
vi.mock("../../components/terminal/terminalExit", () => ({
  onTerminalExit: (id: string, onExit: (code: number, missed?: string) => void) => {
    let on = true;
    void Promise.resolve().then(() => {
      const code = missed.exits.get(id);
      if (on && code !== undefined) onExit(code, missed.outputs.get(id) ?? "");
    });
    return () => {
      on = false;
    };
  },
}));

import { collectTerminals, makePaneLeaf, makeTerminal, type PaneNode } from "../../paneTree";
import { RECONNECT_PROBE_WINDOW_MS, reconnectDelayMs } from "../../reconnect";
import { useSshReconnect } from "./useSshReconnect";

const treeRef: { current: PaneNode | null } = { current: null };
const inject = vi.fn();
let root: Root;

function Harness() {
  const [tree, setTree] = useState<PaneNode | null>(() =>
    makePaneLeaf("p1", [makeTerminal("t1", "Claude", { resumeCmd: "claude --resume abc" })]),
  );
  treeRef.current = tree;
  const [applyTree] = useState(() => (next: PaneNode | null) => setTree(next));
  useSshReconnect({ projectName: "box", tree, treeRef, applyTree, scheduleCmdInject: inject });
  return null;
}

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const tabs = () => collectTerminals(treeRef.current!).map((t) => t.id);

beforeEach(async () => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  missed.exits.clear();
  missed.outputs.clear();
  sessions.clear();
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

describe("a tab whose ssh was over before the tab was there", () => {
  it("tries again until the server answers, then resumes what it ran", async () => {
    missed.exits.set("t1", 255).set("t2", 255);
    bridge.StartTerminal.mockResolvedValueOnce("t2").mockResolvedValueOnce("t3");
    await act(async () => root.render(<Harness />));

    await pass(reconnectDelayMs(1));
    expect(bridge.StartTerminal).toHaveBeenCalledTimes(1);
    expect(tabs()).toEqual(["t1"]);

    await pass(reconnectDelayMs(2) + RECONNECT_PROBE_WINDOW_MS);
    expect(tabs()).toEqual(["t3"]);
    expect(inject).toHaveBeenCalledExactlyOnceWith("t3", "claude --resume abc");
  });

  it("says why each try failed, once per reason", async () => {
    const write = vi.fn();
    sessions.set("t1", { term: { write } });
    const ids = ["t1", "t2", "t3", "t4"];
    ids.forEach((id) => missed.exits.set(id, 255));
    missed.outputs
      .set("t2", "ssh: connect to host box port 22: Connection refused\r\n")
      .set("t3", "ssh: connect to host box port 22: Connection refused\r\n")
      .set("t4", "dev@box: Permission denied (publickey).\r\n");
    ids.slice(1).forEach((id) => bridge.StartTerminal.mockResolvedValueOnce(id));
    bridge.StartTerminal.mockReturnValue(new Promise(() => {}));
    await act(async () => root.render(<Harness />));
    for (const attempt of [1, 2, 3, 4]) await pass(reconnectDelayMs(attempt) + 50);

    const said = write.mock.calls.map(([text]) => text as string);
    expect(said).toHaveLength(2);
    expect(said[0]).toContain("Still trying — ssh: connect to host box port 22: Connection refused");
    expect(said[1]).toContain("Still trying — dev@box: Permission denied (publickey).");
  });

  it("is left alone when its shell simply ended", async () => {
    missed.exits.set("t1", 0);
    await act(async () => root.render(<Harness />));
    await pass(60_000);
    expect(bridge.StartTerminal).not.toHaveBeenCalled();
  });
});
