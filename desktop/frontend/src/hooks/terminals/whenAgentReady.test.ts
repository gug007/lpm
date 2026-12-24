import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  output: undefined as ((data: string) => void) | undefined,
  dialog: null as object | null,
  screen: "",
}));
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: (event: string, cb: (data: string) => void) => {
    if (event !== "pty-output-t1") return () => {};
    h.output = cb;
    return () => (h.output = undefined);
  },
}));
vi.mock("../../components/InteractivePane", () => ({ captureInteractivePaneLog: () => h.screen }));
vi.mock("../../agentDialogScreen", () => ({ readAgentDialog: () => h.dialog }));

import { useTerminalCommands } from "../../store/terminalCommands";
import { pasteModeIn, whenAgentReady } from "./whenAgentReady";

const ON = "\x1b[?2004h";
const OFF = "\x1b[?2004l";
const action = vi.fn();
const shell = (atPrompt: boolean) => useTerminalCommands.setState({ atPrompt: { t1: atPrompt } });

beforeEach(() => {
  vi.useFakeTimers();
  action.mockClear();
  h.dialog = null;
  h.screen = "";
  useTerminalCommands.setState({ byId: {}, atPrompt: {} });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("pasteModeIn", () => {
  it("reads the last paste mode in the output", () => {
    expect(pasteModeIn("hello")).toBeNull();
    expect(pasteModeIn("\x1b[?1004h")).toBeNull();
    expect(pasteModeIn(`${ON}x${OFF}`)).toBe(false);
    expect(pasteModeIn("\x1b[?1004;2004h")).toBe(true);
  });
});

describe("whenAgentReady", () => {
  it("waits through the agent's silent start", () => {
    whenAgentReady("t1", "claude", action);
    h.output?.(`claude\r\n${OFF}`);
    vi.advanceTimersByTime(20_000);
    expect(action).not.toHaveBeenCalled();
    h.output?.(`${ON}Claude Code`);
    vi.advanceTimersByTime(100);
    h.output?.("> ");
    vi.advanceTimersByTime(200);
    expect(action).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(action).toHaveBeenCalledOnce();
    expect(h.output).toBeUndefined();
  });

  it("hears the mode when its sequence arrives in two pieces", () => {
    whenAgentReady("t1", "claude", action);
    h.output?.("Codex\x1b[?20");
    h.output?.("04h");
    vi.advanceTimersByTime(300);
    expect(action).toHaveBeenCalledOnce();
  });

  it("isn't fooled by a shell prompt drawn before the command runs", () => {
    whenAgentReady("t1", "claude", action);
    h.output?.(`$ ${ON}`);
    h.output?.(`claude\r\n${OFF}`);
    vi.advanceTimersByTime(5000);
    expect(action).not.toHaveBeenCalled();
  });

  it("goes ahead with an agent whose screen never stops moving", () => {
    whenAgentReady("t1", "claude", action);
    h.output?.(ON);
    for (let i = 0; i < 35; i++) {
      vi.advanceTimersByTime(100);
      h.output?.(".");
    }
    expect(action).toHaveBeenCalledOnce();
  });

  it("holds the prompt while the agent asks a question", () => {
    h.dialog = {};
    whenAgentReady("t1", "claude", action);
    h.output?.(`${ON}Do you trust this folder?`);
    vi.advanceTimersByTime(90_000);
    expect(action).not.toHaveBeenCalled();
    h.dialog = null;
    h.output?.("> ");
    vi.advanceTimersByTime(300);
    expect(action).toHaveBeenCalledOnce();
  });

  it("waits for Codex to finish starting behind its box", () => {
    h.screen = "› Ask Codex to do anything\n\n  ? for shortcuts";
    whenAgentReady("t1", "codex", action);
    h.output?.(`${ON}OpenAI Codex`);
    vi.advanceTimersByTime(6000);
    expect(action).not.toHaveBeenCalled();
    h.screen = "› Ask Codex to do anything\n\n  GPT-6 Sol default · ~/web\n  ← for agents · ? for shortcuts";
    h.output?.("GPT-6 Sol default");
    vi.advanceTimersByTime(300);
    expect(action).toHaveBeenCalledOnce();
  });

  it("doesn't wait forever on a Codex that keeps that footer", () => {
    h.screen = "  ? for shortcuts";
    whenAgentReady("t1", "codex", action);
    h.output?.(ON);
    vi.advanceTimersByTime(9000);
    expect(action).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1500);
    expect(action).toHaveBeenCalledOnce();
  });

  it("drops the prompt when the agent quits, so the shell never runs it", () => {
    shell(true);
    whenAgentReady("t1", "claude", action);
    shell(false);
    h.output?.("command not found");
    shell(true);
    h.output?.(`$ ${ON}`);
    vi.advanceTimersByTime(90_000);
    expect(action).not.toHaveBeenCalled();
    expect(h.output).toBeUndefined();
  });

  it("still sends to an agent that never asks for pastes", () => {
    whenAgentReady("t1", "claude", action);
    h.output?.("ready");
    vi.advanceTimersByTime(59_000);
    expect(action).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(action).toHaveBeenCalledOnce();
  });

  it("does nothing once cancelled", () => {
    const cancel = whenAgentReady("t1", "claude", action);
    h.output?.(ON);
    cancel();
    vi.advanceTimersByTime(90_000);
    expect(action).not.toHaveBeenCalled();
  });
});
