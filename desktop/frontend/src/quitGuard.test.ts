import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ToastOptions } from "./notifications/types";
import type { LongCommand } from "./quitCommands";
import { STATUS_RUNNING, STATUS_WAITING, type ProjectInfo, type StatusEntry } from "./types";

const bridge = vi.hoisted(() => ({
  quit: vi.fn<(keep?: boolean) => Promise<void>>(() => Promise.resolve()),
  survives: vi.fn<() => Promise<boolean>>(() => Promise.resolve(false)),
  projects: [] as ProjectInfo[],
  running: [] as { id: string; project: string; command: string; since: number | null; told: boolean }[],
  toasts: [] as { kind: string; message: unknown; options?: ToastOptions }[],
  dismissed: [] as unknown[],
  revealed: vi.fn(() => Promise.resolve("main")),
  settings: {} as Record<string, unknown>,
}));

vi.mock("../bridge/commands", () => ({
  QuitApp: bridge.quit,
  TerminalsSurviveQuit: bridge.survives,
  RunningCommands: () => Promise.resolve(bridge.running),
  LoadSettings: () => Promise.resolve(bridge.settings),
  SaveSettings: async (settings: Record<string, unknown>) => void (bridge.settings = settings),
}));
vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: vi.fn() }));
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
  answerInstead,
  cancelQuit,
  checkWaitingToQuit,
  quitNeedsAsking,
  quitNow,
  quitStoppingEverything,
  quitWhenDone,
  requestQuit,
  stopServicesOnQuit,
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
  bridge.running = [];
  bridge.toasts = [];
  stopWaitingToQuit();
  bridge.dismissed = [];
  bridge.revealed.mockClear();
  useQuitGuard.setState({ asking: null, questions: [], commands: [], waiting: false, canKeep: false, services: [] });
});

describe("quit guard", () => {
  it("quits at once when no agent is mid-task, stopping every terminal", async () => {
    bridge.projects = [project("api", [])];
    requestQuit();
    await vi.waitFor(() => expect(bridge.quit).toHaveBeenCalledTimes(1));
    expect(bridge.quit).toHaveBeenCalledWith(false);
    expect(useQuitGuard.getState().asking).toBeNull();
  });

  it("lists this computer's running services with the question", async () => {
    const up = (name: string, ...names: string[]) => ({
      ...project(name, []),
      running: true,
      services: names.map((service) => ({ name: service })) as ProjectInfo["services"],
    });
    bridge.projects = [project("api", [entry("claude_code_a", STATUS_RUNNING)]), up("shop", "web", "db"), up("peer-a1b2c3d4-shop", "web")];
    requestQuit();
    await asked();
    expect(useQuitGuard.getState().services).toEqual([{ name: "shop", services: ["web", "db"] }]);
  });

  it("saves what happens to the services before it quits", async () => {
    bridge.quit.mockImplementationOnce(async () => expect(bridge.settings.stopServicesOnQuit).toBe(true));
    stopServicesOnQuit(true);
    quitNow();
    expect(bridge.quit).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(bridge.quit).toHaveBeenCalledTimes(1));
    await bridge.quit.mock.results[0].value;
  });

  it("stays in lpm and opens the question when you answer instead", async () => {
    bridge.projects = [project("web", [entry("codex_b", STATUS_WAITING)])];
    requestQuit();
    await asked();
    const { questions } = useQuitGuard.getState();
    expect(questions).toEqual([expect.objectContaining({ project: "web", name: "Codex", terminalId: "%codex_b" })]);
    answerInstead(questions[0]);
    expect(useQuitGuard.getState().asking).toBeNull();
    expect(bridge.quit).not.toHaveBeenCalled();
    expect(bridge.revealed).toHaveBeenCalledWith("web", "%codex_b");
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
      { key: "api", name: "api", count: 1, asking: 0, agent: "Claude Code" },
      { key: "web", name: "web", count: 1, asking: 1, agent: "Codex" },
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
    expect(useQuitGuard.getState()).toMatchObject({ asking: null, commands: [], waiting: false, canKeep: false });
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
    quitWhenDone();
    expect(useQuitGuard.getState()).toMatchObject({ asking: null, commands: [], waiting: true, canKeep: false });
    expect(bridge.toasts.at(-1)?.message).toBe("lpm quits when 2 agents finish");

    bridge.projects = [project("api", [entry("claude_code_a", STATUS_RUNNING)])];
    await checkWaitingToQuit();
    expect(bridge.quit).not.toHaveBeenCalled();
    expect(bridge.toasts.at(-1)?.message).toBe("lpm quits when the agent finishes");

    bridge.projects = [project("api", [])];
    await checkWaitingToQuit();
    expect(bridge.quit).toHaveBeenCalledTimes(1);
  });

  it("stops waiting when asked not to quit", async () => {
    bridge.projects = [project("api", [entry("claude_code_a", STATUS_RUNNING)])];
    quitWhenDone();
    stopWaitingToQuit();
    bridge.projects = [];
    await checkWaitingToQuit();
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
      quitWhenDone();
      expect(shown().message).toBe("lpm quits when 2 agents finish");
      expect(shown().options?.description).toBe("Codex in ml-pipeline is waiting for your answer.");
      expect(labels()).toEqual(["Answer Codex", "Quit now", "Don't quit"]);

      expect(shown().options?.action?.staysOpen).toBe(true);
      shown().options?.action?.onClick();
      expect(bridge.revealed).toHaveBeenCalledWith("ml-pipeline", "%codex_b");
      expect(useQuitGuard.getState().waiting).toBe(true);
      expect(bridge.quit).not.toHaveBeenCalled();
    });

    it("keeps up as agents are answered, start and finish, and still quits", async () => {
      agents(entry("codex_b", STATUS_WAITING));
      quitWhenDone();
      agents(entry("codex_b", STATUS_RUNNING));
      await checkWaitingToQuit();
      expect(shown().options?.description).toBeUndefined();
      expect(labels()).toEqual(["Quit now", "Don't quit"]);

      agents(entry("codex_b", STATUS_RUNNING), entry("gemini_c", STATUS_WAITING));
      await checkWaitingToQuit();
      expect(shown().message).toBe("lpm quits when 2 agents finish");
      expect(labels()[0]).toBe("Answer Gemini CLI");

      agents();
      await checkWaitingToQuit();
      expect(bridge.quit).toHaveBeenCalledTimes(1);
      expect(bridge.dismissed).toContain("quit-when-agents-finish");
    });

    it("isn't shown again without news, so closing it sticks until there is some", async () => {
      agents(entry("codex_b", STATUS_WAITING));
      quitWhenDone();
      await checkWaitingToQuit();
      await checkWaitingToQuit();
      expect(bridge.toasts).toHaveLength(1);
    });

    it("comes back when a second Quit is cancelled, still waiting", async () => {
      agents(entry("claude_code_a", STATUS_RUNNING));
      quitWhenDone();
      requestQuit();
      await asked();
      cancelQuit();
      expect(bridge.toasts).toHaveLength(2);
      expect(useQuitGuard.getState().waiting).toBe(true);
      expect(bridge.quit).not.toHaveBeenCalled();
    });
  });

  describe("with commands running", () => {
    const running = (command: string, minutes: number | null, over: Partial<LongCommand> = {}) => ({
      id: command,
      project: "saas-app",
      command,
      since: minutes === null ? null : Date.now() - minutes * 60_000,
      told: true,
      ...over,
    });
    const notice = () => bridge.toasts.at(-1)!;

    beforeEach(() => {
      bridge.projects = [project("saas-app", [])];
    });
    afterEach(() => {
      stopWaitingToQuit();
      vi.useRealTimers();
    });

    it("asks when only a command has run for a while", async () => {
      bridge.running = [running("npm run dev", 2)];
      requestQuit();
      await asked();
      expect(bridge.quit).not.toHaveBeenCalled();
      const { asking, commands } = useQuitGuard.getState();
      expect(asking).toEqual([]);
      expect(commands).toMatchObject([{ place: "saas-app", command: "npm run dev" }]);
    });

    it("asks about one nothing dates, and quits at once over one under a minute", async () => {
      bridge.running = [running("top", null)];
      expect(await quitNeedsAsking()).toBe(true);
      bridge.running = [running("npm test", 0.5)];
      expect(await quitNeedsAsking()).toBe(false);
      requestQuit();
      await vi.waitFor(() => expect(bridge.quit).toHaveBeenCalledWith(false));
    });

    it("waits for the commands too, and keeps Quit now for one that never ends", async () => {
      bridge.projects = [project("saas-app", [entry("claude_code_a", STATUS_RUNNING)])];
      bridge.running = [running("npm run dev", 38), running("pg_restore billing.dump", 12)];
      requestQuit();
      await asked();
      quitWhenDone();
      expect(notice().message).toBe("lpm quits when 1 agent and 2 commands finish");

      bridge.projects = [project("saas-app", [])];
      bridge.running = [running("npm run dev", 38)];
      await checkWaitingToQuit();
      expect(notice().message).toBe("lpm quits when the command finishes");
      expect(notice().options?.description).toBe("npm run dev in saas-app is still running.");
      expect(notice().options?.action?.label).toBe("Quit now");
      expect(bridge.quit).not.toHaveBeenCalled();

      bridge.running = [];
      await checkWaitingToQuit();
      expect(bridge.quit).toHaveBeenCalledTimes(1);
    });

    it("looks again at a command whose shell won't say it ended", async () => {
      vi.useFakeTimers();
      bridge.running = [running("node", 5, { told: false })];
      useQuitGuard.setState({ waiting: true });
      await checkWaitingToQuit();
      bridge.running = [];
      await vi.advanceTimersByTimeAsync(5_000);
      expect(bridge.quit).toHaveBeenCalledTimes(1);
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
