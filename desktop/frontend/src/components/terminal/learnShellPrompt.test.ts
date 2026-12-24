import type { Terminal } from "@xterm/xterm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const host = vi.hoisted(() => ({ foreground: "-zsh", asked: 0 }));
vi.mock("../../../bridge/commands", () => ({
  TerminalForegroundCommand: async () => {
    host.asked++;
    if (host.foreground === "gone") throw new Error("unknown command");
    return host.foreground;
  },
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { applyTerminalCommandEvent, useTerminalCommands } from "../../store/terminalCommands";
import { learnShellPrompt } from "./learnShellPrompt";

const term = (sendFocusMode: boolean) => ({ modes: { sendFocusMode } }) as unknown as Terminal;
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
    Object.assign(host, { foreground: "-zsh", asked: 0 });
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
