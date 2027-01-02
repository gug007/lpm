// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { Terminal } from "@xterm/xterm";
import { useTerminalTargets } from "../../store/terminalTargets";

const WriteTerminal = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("../../../bridge/commands", () => ({ WriteTerminal }));

import { appCopy } from "./appCopy";
import { copyInAgent, copyInOpenCode } from "../../terminal-io";

async function screen(lines: string[]): Promise<Terminal> {
  const term = new Terminal({ cols: 100, rows: 12, allowProposedApi: true });
  await new Promise<void>((resolve) => term.write(lines.join("\r\n"), resolve));
  return term;
}

const run = (agent?: string) =>
  useTerminalTargets.getState().setProjectTargets("web", [{ id: "t1", label: "", emoji: "", historyKey: "", agent }]);

describe("appCopy", () => {
  afterEach(() => useTerminalTargets.getState().clearProject("web"));

  it("asks OpenCode, which never says that it has text selected", async () => {
    run("opencode");
    expect(appCopy(await screen(["Build · Big Pickle OpenCode"]), "t1")).toBe(copyInOpenCode);
  });

  it("knows OpenCode by its screen in a tab that doesn't say what it runs", async () => {
    run();
    const footer = "  C:\\work                         7.1K (4%)  ctrl+p commands";
    expect(appCopy(await screen(["Build · Big Pickle", "", footer]), "t1")).toBe(copyInOpenCode);
    expect(appCopy(await screen([`${footer}    • OpenCode 1.19.6`]), "t1")).toBe(copyInOpenCode);
    expect(appCopy(await screen(["Press ctrl+p commands", "a", "b", "c"]), "t1")).toBeNull();
  });

  it("asks the agent on screen in a tab OpenCode was quit in", async () => {
    run("opencode");
    expect(appCopy(await screen(["❯ ", "  ? for shortcuts · ctrl+c to copy"]), "t1")).toBe(copyInAgent);
  });

  it("asks another agent only while it says a Ctrl+C copies", async () => {
    run("claude");
    expect(appCopy(await screen(["❯ ", "  ? for shortcuts · ctrl+c to copy"]), "t1")).toBe(copyInAgent);
    expect(appCopy(await screen(["❯ ", "  ? for shortcuts"]), "t1")).toBeNull();
  });

  it("asks nothing of a program it doesn't know", async () => {
    run();
    expect(appCopy(await screen(["~", "~", "-- INSERT --"]), "t1")).toBeNull();
    expect(appCopy(await screen(["~"]), "t2")).toBeNull();
  });
});
