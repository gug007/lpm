import { afterEach, describe, expect, it, vi } from "vitest";
import { onPromptSent } from "../conversation/pending";
import { provideDeliverToPane, registerProjectSubmit, sendToTerminal } from "./terminalTargets";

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
    expect(view).toHaveBeenCalledWith("t-tab", "hi");
    expect(pane).not.toHaveBeenCalled();
  });

  it("reaches a terminal no view holds through its pane, and shows the prompt as sent", () => {
    const pane = vi.fn(() => true);
    const sent = vi.fn();
    registerProjectSubmit("__global__", () => undefined);
    provideDeliverToPane(pane);
    const off = onPromptSent("t-support", sent);
    expect(sendToTerminal("__global__", "t-support", "hi")).toBe(true);
    expect(pane).toHaveBeenCalledWith("t-support", "hi");
    expect(sent).toHaveBeenCalled();
    off();
  });

  it("keeps the prompt when no pane draws the terminal", () => {
    expect(sendToTerminal("__global__", "t-gone", "hi")).toBe(false);
  });
});
