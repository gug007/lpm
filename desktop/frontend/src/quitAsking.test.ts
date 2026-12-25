import { beforeEach, describe, expect, it, vi } from "vitest";
import { STATUS_RUNNING, STATUS_WAITING, type ProjectInfo, type StatusEntry } from "./types";

const app = vi.hoisted(() => ({
  detached: new Set<string>(),
  selectProject: vi.fn(),
  setView: vi.fn(),
  focusDetachedProject: vi.fn(() => Promise.resolve(true)),
}));
const reveal = vi.hoisted(() => vi.fn(() => Promise.resolve("main")));

vi.mock("./store/app", () => ({ useAppStore: { getState: () => app } }));
vi.mock("./revealTerminal", () => ({ revealTerminal: reveal }));

import { answerLabel, askingAgents, askingText, openAsking } from "./quitAsking";
import { useSupportChat } from "./support/supportChatStore";
import { GLOBAL_TERMINALS_KEY } from "./terminals";

const NOW = 1_760_000_000_000;
const entry = (key: string, value: string, agoMs = 0, paneID: string | undefined = `t-${key}`): StatusEntry => ({
  key,
  value,
  priority: 0,
  timestamp: NOW - agoMs,
  paneID,
});
const project = (name: string, statusEntries: StatusEntry[], label?: string) =>
  ({ name, label, statusEntries }) as ProjectInfo;

beforeEach(() => {
  vi.clearAllMocks();
  app.detached = new Set();
  useSupportChat.setState({ chat: null });
});

describe("askingAgents", () => {
  it("names each agent that waits and where, the longest wait first", () => {
    const asking = askingAgents(
      [
        project("api", [entry("claude_code_a", STATUS_RUNNING), entry("codex_b", STATUS_WAITING, 1_000)], "Billing"),
        project("ml-pipeline", [entry("codex_c", STATUS_WAITING, 60_000)]),
      ],
      [entry("gemini_d", STATUS_WAITING, 5_000)],
      NOW,
    );
    expect(asking.map(({ name, place }) => [name, place])).toEqual([
      ["Codex", "ml-pipeline"],
      ["Gemini CLI", "Terminals"],
      ["Codex", "Billing"],
    ]);
  });

  it("leaves out a paired computer's agents, which carry on there", () => {
    const waiting = [entry("codex_b", STATUS_WAITING)];
    const asking = askingAgents([project("api", waiting), project("peer-0a1b2c3d-api", waiting)], [], NOW);
    expect(asking.map((agent) => agent.project)).toEqual(["api"]);
  });

  it("says the support chat's agent is in support, not in a tab", () => {
    useSupportChat.setState({
      chat: { id: "1", phase: "chatting", cwd: "/tmp/lpm", terminalId: "t-claude_code_s" } as never,
    });
    const [asking] = askingAgents([], [entry("claude_code_s", STATUS_WAITING)], NOW);
    expect(askingText([asking])).toBe("Claude Code in lpm support is waiting for your answer.");
  });
});

describe("askingText and answerLabel", () => {
  const agent = { project: "ml-pipeline", place: "ml-pipeline", name: "Codex", terminalId: "t", since: NOW };

  it("names the one that waits, counts several, and says nothing without any", () => {
    expect(askingText([])).toBeUndefined();
    expect(askingText([agent])).toBe("Codex in ml-pipeline is waiting for your answer.");
    expect(askingText([agent, agent])).toBe("2 agents are waiting for your answers.");
    expect(answerLabel(agent)).toBe("Answer Codex");
  });

  it("doesn't make up a name for an agent lpm doesn't know", () => {
    const unknown = { ...agent, name: null };
    expect(askingText([unknown])).toBe("An agent in ml-pipeline is waiting for your answer.");
    expect(answerLabel(unknown)).toBe("Answer it");
  });
});

describe("openAsking", () => {
  const at = { place: "", name: "Codex", since: NOW };

  it("opens the agent's own tab, in whichever window that is", async () => {
    await openAsking({ ...at, project: "api", terminalId: "t1" });
    expect(reveal).toHaveBeenCalledWith("api", "t1");
  });

  it("opens the project of an agent that never said its tab", async () => {
    await openAsking({ ...at, project: "api", terminalId: null });
    expect(app.selectProject).toHaveBeenCalledWith("api");
    await openAsking({ ...at, project: GLOBAL_TERMINALS_KEY, terminalId: null });
    expect(app.setView).toHaveBeenCalledWith("terminals");
    app.detached = new Set(["web"]);
    await openAsking({ ...at, project: "web", terminalId: null });
    expect(app.focusDetachedProject).toHaveBeenCalledWith("web");
    expect(app.selectProject).toHaveBeenCalledTimes(1);
  });
});
