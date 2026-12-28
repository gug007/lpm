// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const stopAgent = vi.hoisted(() => vi.fn());
const output = vi.hoisted(() => ({ at: 0 }));
const takeBackPrompt = vi.hoisted(() => vi.fn());
const insertComposerText = vi.hoisted(() => vi.fn());
const noteHandedBack = vi.hoisted(() => vi.fn());
const ownAnswer = vi.hoisted(() => ({ handBackOwnAnswer: vi.fn(() => false), forgetOwnAnswers: vi.fn() }));
vi.mock("../agentStop", () => ({ stopAgent }));
vi.mock("../components/InteractivePane", () => ({ interactivePaneOutputAt: () => output.at }));
vi.mock("../conversation/takeBack", () => ({ takeBackPrompt, noteHandedBack }));
vi.mock("../conversation/ownAnswer", () => ownAnswer);
vi.mock("../store/composerDrafts", () => ({ insertComposerText }));

import { forwardedTo } from "../conversation/agentsTray";
import { noteSentPrompt, stopAgentTab, useAgentStop } from "./useAgentStop";

let root: Root;
let stop: ReturnType<typeof useAgentStop>;
let now = 10_000;

function Harness({ working, takeBack = false }: { working: boolean; takeBack?: boolean }) {
  stop = useAgentStop("t1", "h1", working, takeBack);
  return null;
}

const render = (working: boolean, takeBack = false) =>
  act(() => {
    root.render(<Harness working={working} takeBack={takeBack} />);
  });

beforeEach(() => {
  vi.spyOn(performance, "now").mockImplementation(() => now);
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
  stopAgent.mockReset();
  takeBackPrompt.mockReset();
  insertComposerText.mockReset();
  noteHandedBack.mockReset();
  output.at = 0;
});

describe("useAgentStop", () => {
  it("sends one Esc however often the stop is pressed while it lands", () => {
    render(true);
    stop.stop();
    now += 300;
    stop.stop();
    now += 300;
    stop.stop();
    expect(stopAgent).toHaveBeenCalledTimes(1);
  });

  it("is stopping from the press until the agent stops, or the press didn't take", () => {
    vi.useFakeTimers();
    try {
      render(true);
      expect(stop.stopping).toBe(false);
      act(() => stop.stop());
      expect(stop.stopping).toBe(true);
      render(false);
      expect(stop.stopping).toBe(false);
      render(true);
      act(() => stop.stop());
      act(() => void vi.advanceTimersByTime(5000));
      expect(stop.stopping).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops again when the turn has ended or a new prompt went", () => {
    render(true);
    stop.stop();
    render(false);
    render(true);
    stop.stop();
    expect(stopAgent).toHaveBeenCalledTimes(2);
    stop.sent({ text: "next", images: {} });
    stop.stop();
    expect(stopAgent).toHaveBeenCalledTimes(3);
  });

  it("stops again later only while the agent still draws as it works", () => {
    render(true);
    stop.stop();
    now += 3000;
    output.at = now - 2900;
    stop.stop();
    expect(stopAgent).toHaveBeenCalledTimes(1);
    output.at = now - 100;
    stop.stop();
    expect(stopAgent).toHaveBeenCalledTimes(2);
  });

  it("puts the prompt Claude hands back in the composer, in the chat only", async () => {
    const sent = { text: "fix the typo", images: {} };
    takeBackPrompt.mockResolvedValue(sent);
    render(true);
    stop.sent(sent);
    stop.stop();
    expect(takeBackPrompt).not.toHaveBeenCalled();
    render(false);
    render(true, true);
    stop.sent(sent);
    await act(async () => stop.stop());
    expect(takeBackPrompt).toHaveBeenCalledWith("t1", sent, expect.any(Function));
    expect(insertComposerText).toHaveBeenCalledWith("t1", "h1", "fix the typo", true, {});
  });

  it("says how the stop goes to what looks for the prompt", async () => {
    const sent = { text: "fix the typo", images: {} };
    takeBackPrompt.mockResolvedValue(null);
    render(true, true);
    stop.sent(sent);
    await act(async () => stop.stop());
    const how = takeBackPrompt.mock.calls[0][2];
    expect(how()).toBe("landing");
    render(false, true);
    expect(how()).toBe("landed");
    stop.sent({ text: "another", images: {} });
    expect(how()).toBe("past");
  });

  it("puts a message for an agent at work back as it was written", async () => {
    const sent = { text: forwardedTo("reviewer", "check the footer"), images: {} };
    takeBackPrompt.mockResolvedValue(sent);
    render(true, true);
    stop.sent(sent);
    await act(async () => stop.stop());
    expect(takeBackPrompt).toHaveBeenCalledWith("t1", sent, expect.any(Function));
    expect(insertComposerText).toHaveBeenCalledWith("t1", "h1", "check the footer", true, {});
  });

  it("tells the chat what Claude handed back, and when a new prompt went since", async () => {
    const sent = { text: "fix the typo", images: {} };
    takeBackPrompt.mockResolvedValue(sent);
    render(true, true);
    stop.sent(sent);
    expect(noteHandedBack).toHaveBeenLastCalledWith("t1", null);
    await act(async () => stop.stop());
    expect(noteHandedBack).toHaveBeenLastCalledWith("t1", "fix the typo");

    takeBackPrompt.mockResolvedValue(null);
    stop.sent(sent);
    now += 3000;
    output.at = now;
    await act(async () => stop.stop());
    expect(noteHandedBack).toHaveBeenLastCalledWith("t1", null);
  });

  it("takes back a prompt sent from outside the input, such as one edited in its place", async () => {
    const sent = { text: "[Image #1] fix the typo", images: { 1: "/tmp/a.png" } };
    takeBackPrompt.mockResolvedValue(sent);
    render(true, true);
    noteSentPrompt("t1", sent);
    noteSentPrompt("other", { text: "elsewhere", images: {} });
    await act(async () => stop.stop());
    expect(takeBackPrompt).toHaveBeenCalledWith("t1", sent, expect.any(Function));
    expect(insertComposerText).toHaveBeenCalledWith("t1", "h1", sent.text, true, sent.images);
  });

  it("takes back an answer given in the turn, not the prompt that began it", () => {
    render(true, true);
    stop.sent({ text: "ask me", images: {} });
    expect(ownAnswer.forgetOwnAnswers).toHaveBeenCalledWith("t1");
    ownAnswer.handBackOwnAnswer.mockReturnValueOnce(true);
    stop.stop();
    expect(ownAnswer.handBackOwnAnswer).toHaveBeenCalledWith("t1");
    expect(takeBackPrompt).not.toHaveBeenCalled();
  });
});

describe("stopAgentTab", () => {
  it("presses the tab's own Stop while its composer is there", () => {
    render(true);
    act(() => stop.stop());
    act(() => stopAgentTab("t1", "claude"));
    expect(stopAgent).toHaveBeenCalledTimes(1);
  });

  it("stops an agent whose tab isn't on screen once, however often it is asked while that lands", () => {
    stopAgentTab("behind", "opencode");
    now += 300;
    stopAgentTab("behind", "opencode");
    expect(stopAgent.mock.calls).toEqual([["behind", "opencode"]]);
    now += 3000;
    stopAgentTab("behind", "opencode");
    expect(stopAgent).toHaveBeenCalledTimes(2);
  });
});
