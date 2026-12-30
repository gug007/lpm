import { afterEach, describe, expect, it, vi } from "vitest";
import { onPromptSent } from "../conversation/pending";
import { agentTargets, provideDeliverToPane, registerProjectSubmit, sendToTerminal } from "./terminalTargets";

describe("agentTargets", () => {
  it("offers only tabs whose agent is still running", () => {
    const claude = { id: "t1", label: "", emoji: "", historyKey: "h1", agent: "claude" };
    const shell = { ...claude, id: "t2", agent: "" };
    const ended = { ...claude, id: "t3", ended: true };
    expect(agentTargets([claude, shell, ended]).map((t) => t.id)).toEqual(["t1"]);
    expect(agentTargets(undefined)).toEqual([]);
  });
});

afterEach(() => {
  registerProjectSubmit("__global__", null);
  provideDeliverToPane(() => undefined);
});

describe("sendToTerminal", () => {
  it("leaves a terminal its project's view holds to that view", () => {
    const view = vi.fn(() => false);
    const pane = vi.fn(() => true);
    registerProjectSubmit("__global__", view);
    provideDeliverToPane(pane);
    expect(sendToTerminal("__global__", "t-tab", "hi")).toBe(false);
    expect(view).toHaveBeenCalledWith("t-tab", "hi", undefined);
    expect(pane).not.toHaveBeenCalled();
  });

  it("reaches a terminal no view holds through its pane, and shows the prompt as sent", () => {
    const pane = vi.fn(() => true);
    const sent = vi.fn();
    registerProjectSubmit("__global__", () => undefined);
    provideDeliverToPane(pane);
    const off = onPromptSent("t-support", sent);
    expect(sendToTerminal("__global__", "t-support", "hi")).toBe(true);
    expect(pane).toHaveBeenCalledWith("t-support", "hi", undefined);
    expect(sent).toHaveBeenCalled();
    off();
  });

  it("tells the view and the pane when Claude is to take the prompt at once", () => {
    const view = vi.fn((id: string) => (id === "t-tab" ? true : undefined));
    const pane = vi.fn(() => true);
    registerProjectSubmit("__global__", view);
    provideDeliverToPane(pane);
    sendToTerminal("__global__", "t-tab", "hi", true);
    expect(view).toHaveBeenCalledWith("t-tab", "hi", true);
    sendToTerminal("__global__", "t-support", "hi", true);
    expect(pane).toHaveBeenCalledWith("t-support", "hi", true);
  });

  it("keeps the prompt when no pane draws the terminal", () => {
    expect(sendToTerminal("__global__", "t-gone", "hi")).toBe(false);
  });
});
