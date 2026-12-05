// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const stopAgent = vi.hoisted(() => vi.fn());
const output = vi.hoisted(() => ({ at: 0 }));
const takeBackPrompt = vi.hoisted(() => vi.fn());
const insertComposerText = vi.hoisted(() => vi.fn());
vi.mock("../agentStop", () => ({ stopAgent }));
vi.mock("../components/InteractivePane", () => ({ interactivePaneOutputAt: () => output.at }));
vi.mock("../conversation/takeBack", () => ({ takeBackPrompt }));
vi.mock("../store/composerDrafts", () => ({ insertComposerText }));

import { useAgentStop, type AgentStop } from "./useAgentStop";

let root: Root;
let stop: AgentStop;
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
    expect(takeBackPrompt).toHaveBeenCalledWith("t1", sent);
    expect(insertComposerText).toHaveBeenCalledWith("t1", "h1", "fix the typo", true, {});
  });
});
