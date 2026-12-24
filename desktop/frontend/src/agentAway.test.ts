import { beforeEach, describe, expect, it, vi } from "vitest";

const io = vi.hoisted(() => ({
  written: [] as [string, string][],
  toasts: [] as { message: string; action?: { label: string; onClick: () => void } }[],
  relaunch: "claude --permission-mode auto",
}));

vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./terminal-io", () => ({
  sendTerminalInput: async (id: string, data: string) => {
    io.written.push([id, data]);
  },
}));
vi.mock("./agentRelaunch", () => ({ agentRelaunchCmd: async () => io.relaunch }));
vi.mock("./notifications/toast", () => ({
  toast: {
    error: (message: string, options: { action?: { label: string; onClick: () => void } }) =>
      io.toasts.push({ message, action: options.action }),
  },
}));

import { heldFromShell, type AgentTarget } from "./agentAway";
import { applyTerminalCommandEvent, useTerminalCommands } from "./store/terminalCommands";

const target: AgentTarget = {
  projectName: "app",
  terminalId: "term",
  agent: "Claude",
  launchCmd: "claude --resume s --permission-mode auto",
};

const shellAtPrompt = () => applyTerminalCommandEvent({ id: "term", at: 1 });
const running = (command: string) => applyTerminalCommandEvent({ id: "term", command, at: 1 });

beforeEach(() => {
  useTerminalCommands.setState({ byId: {}, atPrompt: {} });
  io.written = [];
  io.toasts = [];
});

describe("heldFromShell", () => {
  it("lets a prompt through while the agent runs", () => {
    running("claude --resume s --permission-mode auto");
    expect(heldFromShell(target)).toBe(false);
    expect(io.toasts).toEqual([]);
  });

  it("lets a prompt through where the shell doesn't report its prompt", () => {
    expect(heldFromShell(target)).toBe(false);
  });

  it("holds a prompt back from a shell its agent left, and offers to start it", async () => {
    shellAtPrompt();
    expect(heldFromShell(target)).toBe(true);
    expect(io.toasts).toEqual([expect.objectContaining({ message: "Claude isn't running in this tab" })]);
    const start = io.toasts[0].action!;
    expect(start.label).toBe("Start Claude");
    start.onClick();
    await vi.waitFor(() => expect(io.written).toEqual([["term", "claude --permission-mode auto\n"]]));

    expect(heldFromShell(target)).toBe(false);
    running("claude --permission-mode auto");
    shellAtPrompt();
    expect(heldFromShell(target)).toBe(true);
  });

  it("types nothing once something else has the terminal", async () => {
    shellAtPrompt();
    heldFromShell(target);
    running("vim");
    io.toasts[0].action!.onClick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(io.written).toEqual([]);
  });

  it("offers nothing to start without a command for it", () => {
    shellAtPrompt();
    expect(heldFromShell({ ...target, launchCmd: undefined })).toBe(true);
    expect(io.toasts[0].action).toBeUndefined();
  });
});
