import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ToastOptions } from "./notifications/types";
import { STATUS_RUNNING, STATUS_WAITING, type ProjectInfo, type StatusEntry } from "./types";

const bridge = vi.hoisted(() => ({
  quit: vi.fn<(keep?: boolean) => Promise<void>>(() => Promise.resolve()),
  survives: vi.fn<() => Promise<boolean>>(() => Promise.resolve(false)),
  projects: [] as ProjectInfo[],
  toasts: [] as { kind: string; message: unknown; options?: ToastOptions }[],
  dismissed: [] as unknown[],
  revealed: vi.fn(() => Promise.resolve("main")),
}));

vi.mock("../bridge/commands", () => ({ QuitApp: bridge.quit, TerminalsSurviveQuit: bridge.survives }));
vi.mock("./store/app", () => ({
  useAppStore: { getState: () => ({ projects: bridge.projects }) },
}));
vi.mock("./revealTerminal", () => ({ revealTerminal: bridge.revealed }));
vi.mock("./store/globalAgentStatus", () => ({
  useGlobalAgentStatus: { getState: () => ({ entries: [] }) },
}));
vi.mock("./notifications/toast", () => ({
  toast: Object.assign(vi.fn(), {
    loading: (message: unknown, options?: ToastOptions) => {
      bridge.toasts.push({ kind: "loading", message, options });
      return options?.id ?? "t";
    },
    error: vi.fn(),
    dismiss: (id: unknown) => bridge.dismissed.push(id),
  }),
}));

import {
  cancelQuit,
  checkWaitingToQuit,
  quitNow,
  quitStoppingEverything,
  quitWhenAgentsFinish,
  requestQuit,
  stopWaitingToQuit,
  useQuitGuard,
  waitingText,
} from "./quitGuard";

const NOW = Date.now();

const entry = (key: string, value: string): StatusEntry => ({
  key,
  value,
  priority: 0,
  timestamp: NOW,
  paneID: `%${key}`,
});

function project(name: string, statusEntries: StatusEntry[]): ProjectInfo {
  return {
    name,
    session: name,
    root: `/Users/dev/${name}`,
    running: false,
    services: [],
    allServices: [],
    actions: [],
    profiles: [],
    activeProfile: "",
    statusEntries,
    isRemote: false,
  };
}

/** The question is asked once the app says whether terminals outlive it. */
const asked = () => vi.waitFor(() => expect(useQuitGuard.getState().asking).not.toBeNull());

beforeEach(() => {
  bridge.quit.mockClear();
  bridge.survives.mockReset();
  bridge.survives.mockImplementation(() => Promise.resolve(false));
  bridge.projects = [];
  bridge.toasts = [];
  stopWaitingToQuit();
  bridge.dismissed = [];
  bridge.revealed.mockClear();
  useQuitGuard.setState({ asking: null, waiting: false, canKeep: false });
});

describe("quit guard", () => {
  it("quits at once when no agent is mid-task, stopping every terminal", () => {
    bridge.projects = [project("api", [])];
    requestQuit();
    expect(bridge.quit).toHaveBeenCalledTimes(1);
    expect(bridge.quit).toHaveBeenCalledWith(false);
    expect(useQuitGuard.getState().asking).toBeNull();
  });

  it("asks first when an agent is working or waiting on a question", async () => {
    bridge.projects = [
      project("api", [entry("claude_code_a", STATUS_RUNNING)]),
      project("web", [entry("codex_b", STATUS_WAITING)]),
    ];
    requestQuit();
    await asked();
    expect(bridge.quit).not.toHaveBeenCalled();
    expect(useQuitGuard.getState().asking).toEqual([
      { key: "api", name: "api", count: 1, asking: 0 },
      { key: "web", name: "web", count: 1, asking: 1 },
    ]);
  });

  it("cancel keeps lpm open", async () => {
    bridge.projects = [project("api", [entry("claude_code_a", STATUS_RUNNING)])];
    requestQuit();
    await asked();
    cancelQuit();
    expect(useQuitGuard.getState().asking).toBeNull();
    expect(bridge.quit).not.toHaveBeenCalled();
  });

  it("quit now ends the agents", async () => {
    bridge.projects = [project("api", [entry("claude_code_a", STATUS_RUNNING)])];
    requestQuit();
    await asked();
    quitNow();
    expect(bridge.quit).toHaveBeenCalledTimes(1);
    expect(bridge.quit).toHaveBeenCalledWith(false);
    expect(useQuitGuard.getState()).toEqual({ asking: null, waiting: false, canKeep: false });
  });

  it("offers to keep agents running when their terminals can outlive lpm", async () => {
    bridge.survives.mockImplementation(() => Promise.resolve(true));
    bridge.projects = [project("api", [entry("claude_code_a", STATUS_RUNNING)])];
    requestQuit();
    await asked();
    expect(useQuitGuard.getState().canKeep).toBe(true);
    quitNow();
    expect(bridge.quit).toHaveBeenCalledWith(true);
    expect(useQuitGuard.getState().asking).toBeNull();
  });

  it("stops everything when asked to, even where agents could keep running", async () => {
    bridge.survives.mockImplementation(() => Promise.resolve(true));
    bridge.projects = [project("api", [entry("claude_code_a", STATUS_RUNNING)])];
    requestQuit();
    await asked();
    quitStoppingEverything();
    expect(bridge.quit).toHaveBeenCalledWith(false);
  });

  it("a second Quit while asked keeps agents running where they can be", async () => {
    bridge.survives.mockImplementation(() => Promise.resolve(true));
    bridge.projects = [project("api", [entry("claude_code_a", STATUS_RUNNING)])];
    requestQuit();
    await asked();
    requestQuit();
    expect(bridge.quit).toHaveBeenCalledWith(true);
  });

  it("asks the old way when the app can't tell whether terminals outlive it", async () => {
    bridge.survives.mockImplementation(() => Promise.reject(new Error("gone")));
    bridge.projects = [project("api", [entry("claude_code_a", STATUS_RUNNING)])];
    requestQuit();
    await asked();
    expect(useQuitGuard.getState().canKeep).toBe(false);
  });

  it("waits for the last agent to finish, then quits", async () => {
    bridge.projects = [project("api", [entry("claude_code_a", STATUS_RUNNING), entry("codex_b", STATUS_RUNNING)])];
    requestQuit();
    await asked();
    quitWhenAgentsFinish();
    expect(useQuitGuard.getState()).toEqual({ asking: null, waiting: true, canKeep: false });
    expect(bridge.toasts.at(-1)?.message).toBe("lpm quits when 2 agents finish");

    bridge.projects = [project("api", [entry("claude_code_a", STATUS_RUNNING)])];
    checkWaitingToQuit();
    expect(bridge.quit).not.toHaveBeenCalled();
    expect(bridge.toasts.at(-1)?.message).toBe("lpm quits when the agent finishes");

    bridge.projects = [project("api", [])];
    checkWaitingToQuit();
    expect(bridge.quit).toHaveBeenCalledTimes(1);
  });

  it("stops waiting when asked not to quit", () => {
    bridge.projects = [project("api", [entry("claude_code_a", STATUS_RUNNING)])];
    quitWhenAgentsFinish();
    stopWaitingToQuit();
    bridge.projects = [];
    checkWaitingToQuit();
    expect(bridge.quit).not.toHaveBeenCalled();
    expect(bridge.dismissed).toContain("quit-when-agents-finish");
  });

  describe("the waiting notice", () => {
    const shown = () => bridge.toasts.at(-1)!;
    const labels = () => {
      const { action, actions = [], cancel } = shown().options!;
      return [action, ...actions, cancel].map((a) => a?.label);
    };
    const agents = (...entries: StatusEntry[]) => (bridge.projects = [project("ml-pipeline", entries)]);

    it("names the agent that waits, opens its tab and keeps waiting to quit", () => {
      agents(entry("codex_b", STATUS_WAITING), entry("claude_code_a", STATUS_RUNNING));
      quitWhenAgentsFinish();
      expect(shown().message).toBe("lpm quits when 2 agents finish");
      expect(shown().options?.description).toBe("Codex in ml-pipeline is waiting for your answer.");
      expect(labels()).toEqual(["Answer Codex", "Quit now", "Don't quit"]);

      expect(shown().options?.action?.staysOpen).toBe(true);
      shown().options?.action?.onClick();
      expect(bridge.revealed).toHaveBeenCalledWith("ml-pipeline", "%codex_b");
      expect(useQuitGuard.getState().waiting).toBe(true);
      expect(bridge.quit).not.toHaveBeenCalled();
    });

    it("keeps up as agents are answered, start and finish, and still quits", () => {
      agents(entry("codex_b", STATUS_WAITING));
      quitWhenAgentsFinish();
      agents(entry("codex_b", STATUS_RUNNING));
      checkWaitingToQuit();
      expect(shown().options?.description).toBeUndefined();
      expect(labels()).toEqual(["Quit now", "Don't quit"]);

      agents(entry("codex_b", STATUS_RUNNING), entry("gemini_c", STATUS_WAITING));
      checkWaitingToQuit();
      expect(shown().message).toBe("lpm quits when 2 agents finish");
      expect(labels()[0]).toBe("Answer Gemini CLI");

      agents();
      checkWaitingToQuit();
      expect(bridge.quit).toHaveBeenCalledTimes(1);
      expect(bridge.dismissed).toContain("quit-when-agents-finish");
    });

    it("isn't shown again without news, so closing it sticks until there is some", () => {
      agents(entry("codex_b", STATUS_WAITING));
      quitWhenAgentsFinish();
      checkWaitingToQuit();
      checkWaitingToQuit();
      expect(bridge.toasts).toHaveLength(1);
    });

    it("comes back when a second Quit is cancelled, still waiting", async () => {
      agents(entry("claude_code_a", STATUS_RUNNING));
      quitWhenAgentsFinish();
      requestQuit();
      await asked();
      cancelQuit();
      expect(bridge.toasts).toHaveLength(2);
      expect(useQuitGuard.getState().waiting).toBe(true);
      expect(bridge.quit).not.toHaveBeenCalled();
    });
  });

  it("words the wait by how many are left", () => {
    expect(waitingText([{ key: "a", name: "a", count: 1, asking: 0 }])).toBe("lpm quits when the agent finishes");
    expect(
      waitingText([
        { key: "a", name: "a", count: 2, asking: 0 },
        { key: "b", name: "b", count: 1, asking: 1 },
      ]),
    ).toBe("lpm quits when 3 agents finish");
  });
});
