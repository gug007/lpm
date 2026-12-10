import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ConversationItem } from "./types";

const tab = vi.hoisted(() => ({ working: false, stops: true, input: null as string | null, keys: [] as string[] }));

vi.mock("../agentStop", () => ({
  stopAgent: vi.fn(() => {
    tab.keys.push("stop");
    if (tab.stops) tab.working = false;
  }),
}));
vi.mock("../terminal-io", () => ({
  sendTerminalInput: vi.fn(async (_id: string, data: string) => {
    tab.keys.push(data);
    if (data === "\x1b") tab.input = null;
  }),
}));
vi.mock("./agentScreen", async () => {
  const { agentInput } = await import("./rewindScreen");
  const rule = "─".repeat(40);
  const screenRows = () => ["⏺ ok", rule, tab.input === null ? "❯ " : `❯ ${tab.input}`, rule];
  return {
    screenRows,
    heldInput: () => agentInput(screenRows()),
    sleep: async () => {},
    until: async <T,>(read: () => T) => read() || null,
  };
});
vi.mock("./rewind", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./rewind")>()),
  rewindAgent: vi.fn(async () => {
    tab.keys.push("rewind");
  }),
}));

const { rewindForResend } = await import("./resend");
const { rewindAgent } = await import("./rewind");

const prompt = (id: string, text: string): ConversationItem => ({ id, kind: "prompt", text });
const answer = (id: string): ConversationItem => ({ id, kind: "text", text: "ok" });

const resend = (id: string, items: ConversationItem[], code = false) =>
  rewindForResend("term", id, code, () => items, () => tab.working);

beforeEach(() => {
  tab.working = false;
  tab.stops = true;
  tab.input = null;
  tab.keys = [];
  vi.mocked(rewindAgent).mockClear();
});

describe("rewindForResend", () => {
  it("rewinds a Claude between turns without stopping it", async () => {
    await resend("p1", [prompt("p1", "Fix it"), answer("a1"), prompt("p2", "Ship it")], true);
    expect(tab.keys).toEqual(["rewind"]);
    expect(rewindAgent).toHaveBeenCalledWith("term", { prompt: "Fix it", later: ["Ship it"], changed: 0, ran: false, paths: [] }, true);
  });

  it("stops a working Claude before it rewinds", async () => {
    tab.working = true;
    await resend("p1", [prompt("p1", "Fix it"), answer("a1"), prompt("p2", "Ship it")]);
    expect(tab.keys).toEqual(["stop", "rewind"]);
  });

  it("takes nothing back past a prompt Claude let go of as it stopped", async () => {
    tab.working = true;
    vi.mocked((await import("../agentStop")).stopAgent).mockImplementationOnce(() => {
      tab.keys.push("stop");
      tab.working = false;
      tab.input = "[Image #1] Ship it";
    });
    await resend("p2", [prompt("p1", "Fix it"), answer("a1"), prompt("p2", "Ship it")]);
    expect(tab.keys).toEqual(["stop", "\x1b", "\x1b"]);
    expect(rewindAgent).not.toHaveBeenCalled();
  });

  it("doesn't count a later prompt Claude let go of on the way up its list", async () => {
    tab.input = "Fix it";
    await resend("p1", [prompt("p1", "Fix it"), answer("a1"), prompt("p2", "Fix it")]);
    expect(rewindAgent).toHaveBeenCalledWith("term", { prompt: "Fix it", later: [], changed: 0, ran: false, paths: [] }, false);
  });

  it("says so when Claude won't stop, and rewinds nothing", async () => {
    tab.working = true;
    tab.stops = false;
    await expect(resend("p1", [prompt("p1", "Fix it")])).rejects.toThrow("Claude didn't stop. Check the terminal.");
    expect(tab.keys).toEqual(["stop", "stop"]);
    expect(rewindAgent).not.toHaveBeenCalled();
  });
});
