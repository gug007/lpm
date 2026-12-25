// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  outputs: new Map<string, (data: string) => void>(),
  signIn: vi.fn(),
  type: vi.fn(async () => {}),
}));
vi.mock("../../../bridge/commands", () => ({ TerminalSignIn: h.signIn }));
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: (event: string, cb: (data: string) => void) => {
    h.outputs.set(event, cb);
    return () => h.outputs.delete(event);
  },
}));
vi.mock("../../components/InteractivePane", () => ({
  interactivePaneOutputAt: () => 0,
  pasteIntoTerminal: () => false,
}));
vi.mock("../../terminal-io", () => ({ sendTerminalInput: h.type }));

import { agentStarted, agentStarting } from "../../agentStarting";
import { useCmdInject } from "./useCmdInject";

let root: Root;
let inject: ReturnType<typeof useCmdInject>;

function Harness() {
  inject = useCmdInject({ submitPromptRef: { current: undefined } });
  return null;
}

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const output = (data: string) => act(async () => h.outputs.get("pty-output-t1")?.(data));

beforeEach(async () => {
  vi.useFakeTimers();
  h.outputs.clear();
  h.type.mockClear();
  h.signIn.mockReset();
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Harness />));
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

describe("a command typed for a tab", () => {
  it("goes in once a local shell drew its prompt", async () => {
    h.signIn.mockResolvedValue(null);
    inject.scheduleCmdInject("t1", "claude");
    await output("$ ");
    await pass(200);
    expect(h.type).toHaveBeenCalledExactlyOnceWith("t1", "claude\n");
  });

  it("goes into a local shell that draws nothing after a while", async () => {
    h.signIn.mockResolvedValue(null);
    inject.scheduleCmdInject("t1", "claude");
    await pass(3100);
    expect(h.type).toHaveBeenCalledOnce();
  });

  it("goes in on a machine with an lpm too old to say", async () => {
    h.signIn.mockRejectedValue(new Error("Command terminal_sign_in not found"));
    inject.scheduleCmdInject("t1", "claude");
    await output("$ ");
    await pass(200);
    expect(h.type).toHaveBeenCalledOnce();
  });

  it("never answers ssh asking for a password, however long that takes", async () => {
    h.signIn.mockResolvedValue("login");
    inject.scheduleCmdInject("t1", "claude");
    await output("dev@box's password: ");
    await pass(120_000);
    expect(h.type).not.toHaveBeenCalled();

    h.signIn.mockResolvedValue("ready");
    await output("dev@box:~$ ");
    await pass(200);
    expect(h.type).toHaveBeenCalledExactlyOnceWith("t1", "claude\n");
  });

  it("waits for the prompt of a slow server", async () => {
    h.signIn.mockResolvedValue("starting");
    inject.scheduleCmdInject("t1", "claude");
    await pass(12_000);
    expect(h.type).not.toHaveBeenCalled();

    h.signIn.mockResolvedValue("ready");
    await output("dev@box:~$ ");
    await pass(200);
    expect(h.type).toHaveBeenCalledOnce();
  });

  it("goes in at last on a server whose shell never draws", async () => {
    h.signIn.mockResolvedValue("starting");
    inject.scheduleCmdInject("t1", "claude");
    await pass(25_000);
    expect(h.type).toHaveBeenCalledOnce();
  });

  it("is dropped with the project's page", async () => {
    let answer: (state: string) => void = () => {};
    h.signIn.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    inject.scheduleCmdInject("t1", "claude");
    await output("$ ");
    await pass(200);
    const started = agentStarted("t1");
    inject.cancelPendingInjects();
    await act(async () => answer("ready"));
    expect(h.type).not.toHaveBeenCalled();
    expect(agentStarting("t1")).toBe(false);
    expect(await started).toBe(false);
  });
});
