import type { Terminal } from "@xterm/xterm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const host = vi.hoisted(() => ({ foreground: "-zsh", asked: 0, atPrompt: null as boolean | null }));
vi.mock("../../../bridge/commands", () => ({
  TerminalForegroundCommand: async () => {
    host.asked++;
    if (host.foreground === "gone") throw new Error("unknown command");
    return host.foreground;
  },
  TerminalAtPrompt: async () => {
    if (host.atPrompt === null) throw new Error("unknown command");
    return host.atPrompt;
  },
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { agentStarting, noteAgentStarting, noteAgentTyped, notePastesMarked } from "../../agentStarting";
import { applyTerminalCommandEvent, useTerminalCommands } from "../../store/terminalCommands";
import { learnChatShell, learnShellPrompt, noticeProgram } from "./learnShellPrompt";

const term = (sendFocusMode: boolean, bracketedPasteMode = false) =>
  ({ modes: { sendFocusMode, bracketedPasteMode } }) as unknown as Terminal;
const atPrompt = () => useTerminalCommands.getState().atPrompt.t1;

async function learned(focus = false) {
  learnShellPrompt("t1", term(focus));
  await vi.advanceTimersByTimeAsync(2_000);
  return atPrompt();
}

describe("learnShellPrompt", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { setTimeout });
    Object.assign(host, { foreground: "-zsh", asked: 0, atPrompt: null });
    useTerminalCommands.setState({ byId: {}, atPrompt: {} });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("learns of a shell that was at its prompt before the window showed it", async () => {
    expect(await learned()).toBe(true);
  });

  it("says nothing while a program runs, or where that can't be told", async () => {
    for (const foreground of ["node server.js", "", "gone"]) {
      host.foreground = foreground;
      expect(await learned()).toBeUndefined();
    }
  });

  it("says nothing for a shell that would never say it runs a command", async () => {
    for (const foreground of ["-fish", "nu", "pwsh -NoLogo", "powershell.exe"]) {
      host.foreground = foreground;
      expect(await learned()).toBeUndefined();
    }
  });

  it("goes by what runs in the terminal, not by what a crashed agent left on", async () => {
    host.atPrompt = true;
    expect(await learned(true)).toBe(true);
  });

  it("says nothing for a script that goes by its shell's name", async () => {
    Object.assign(host, { foreground: "zsh run-agent.sh", atPrompt: false });
    expect(await learned()).toBeUndefined();
  });

  it("learns at once for a chat whose terminal isn't here, and only for sure", async () => {
    await learnChatShell("t1");
    expect(atPrompt()).toBeUndefined();
    host.atPrompt = true;
    noteAgentStarting("t1", "claude");
    await learnChatShell("t1");
    expect(atPrompt()).toBeUndefined();
    noteAgentTyped("t1");
    applyTerminalCommandEvent({ id: "t1", command: "claude", at: 1 });
    applyTerminalCommandEvent({ id: "t1", code: 1, at: 2 });
    useTerminalCommands.setState({ byId: {}, atPrompt: {} });
    await learnChatShell("t1");
    expect(atPrompt()).toBe(true);
  });

  describe("in an older bash, which only says how a command ended", () => {
    const atBashPrompt = () => applyTerminalCommandEvent({ id: "t1", code: 0, at: 1 });

    it("notices the agent once it runs, and the shell again once it quit", async () => {
      atBashPrompt();
      expect(atPrompt()).toBe(true);
      host.foreground = "claude";
      await noticeProgram("t1", term(true));
      expect(atPrompt()).toBe(false);
      atBashPrompt();
      expect(atPrompt()).toBe(true);
    });

    it("has a prompt for a starting agent wait no longer than the agent takes", async () => {
      atBashPrompt();
      noteAgentStarting("t1", "claude");
      noteAgentTyped("t1");
      notePastesMarked("t1");
      expect(agentStarting("t1")).toBe(true);
      host.foreground = "claude";
      await noticeProgram("t1", term(true, true));
      expect(agentStarting("t1")).toBe(false);
    });

    it("isn't fooled by a prompt that asks for focus reports itself, or a program that quit at once", async () => {
      atBashPrompt();
      await noticeProgram("t1", term(true));
      expect(atPrompt()).toBe(true);
      host.foreground = "claude";
      await noticeProgram("t1", term(false));
      expect(atPrompt()).toBe(true);
    });

    it("asks nothing where the shell said what runs, or never said anything", async () => {
      await noticeProgram("t1", term(true));
      expect(atPrompt()).toBeUndefined();
      applyTerminalCommandEvent({ id: "t1", command: "claude", at: 1 });
      await noticeProgram("t1", term(true));
      expect([host.asked, atPrompt()]).toEqual([0, false]);
    });
  });

  it("takes an agent a shell script runs for the agent it is", async () => {
    host.foreground = "bash run-claude.sh";
    expect(await learned(true)).toBeUndefined();
  });

  it("asks nothing of a shell that has reported itself", async () => {
    learnShellPrompt("t1", term(false));
    applyTerminalCommandEvent({ id: "t1", command: "claude", at: 1 });
    await vi.advanceTimersByTimeAsync(2_000);
    expect([host.asked, atPrompt()]).toEqual([0, false]);
  });
});
