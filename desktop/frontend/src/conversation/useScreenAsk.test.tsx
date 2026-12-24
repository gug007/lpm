// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { notifyPaneOutput } from "../components/terminal/paneOutput";
import { noteAnswered } from "./answeredAsk";
import { useScreenAsk } from "./useScreenAsk";

const screen = vi.hoisted(() => ({ read: vi.fn(), rows: [] as string[] }));
const bridge = vi.hoisted(() => ({ AgentAsks: vi.fn(async (_terminalId: string) => {}) }));
vi.mock("../../bridge/commands", () => bridge);
vi.mock("../agentDialogScreen", () => ({ readAgentDialog: screen.read }));
vi.mock("../hooks/useAgentModelSwitch", () => ({ isSwitchingModel: () => false }));
vi.mock("./agentScreen", () => ({ screenRows: () => screen.rows, screenCols: () => 80 }));

let root: Root;
let asking: boolean;
let aside: boolean;

function Probe({ terminalId, working }: { terminalId: string | null; working: boolean }) {
  ({ asking, aside } = useScreenAsk(terminalId, working));
  return null;
}

const show = (terminalId: string | null, working = false) =>
  act(() => root.render(<Probe terminalId={terminalId} working={working} />));
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  screen.read.mockReset().mockReturnValue(null);
  screen.rows = [];
  bridge.AgentAsks.mockClear();
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

describe("useScreenAsk", () => {
  it("sees a question beside the input box apart, and tells lpm nothing of it", () => {
    const rule = "─".repeat(40);
    screen.rows = [
      "  ╭ Allow example.org in the sandbox?",
      "  ╰ ctrl+x y always · ctrl+x o this session · ctrl+x d deny",
      "",
      rule,
      "❯ ",
      rule,
    ];
    show("t1", true);
    wait(500);
    expect({ asking, aside }).toEqual({ asking: false, aside: true });
    expect(bridge.AgentAsks).not.toHaveBeenCalled();

    screen.read.mockClear();
    for (let i = 0; i < 20; i++) {
      notifyPaneOutput("t1");
      wait(250);
    }
    expect(screen.read).not.toHaveBeenCalled();
  });

  it("sees a question already on screen, and one drawn later", () => {
    screen.read.mockReturnValue({});
    show("t1");
    expect(asking).toBe(true);

    screen.read.mockReturnValue(null);
    notifyPaneOutput("t1");
    wait(250);
    expect(asking).toBe(false);

    screen.read.mockReturnValue({});
    notifyPaneOutput("t2");
    wait(250);
    expect(asking).toBe(false);
    notifyPaneOutput("t1");
    wait(250);
    expect(asking).toBe(true);
  });

  it("reads once for a run of writes, and never while nothing is drawn", () => {
    show("t1");
    expect(screen.read).toHaveBeenCalledTimes(1);
    wait(60_000);
    expect(screen.read).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 5; i++) notifyPaneOutput("t1");
    wait(250);
    expect(screen.read).toHaveBeenCalledTimes(2);
  });

  it("takes nothing over the agent's input box, or in it, for a question", () => {
    const rule = "─".repeat(40);
    screen.read.mockReturnValue({});
    screen.rows = ["⏺ Done.", "", rule, "❯ 1. fix the cart", "  2. add a badge", rule, "  ? for shortcuts"];
    show("t1");
    expect(asking).toBe(false);

    screen.rows = [rule, "  Use this folder?", "", "  ❯ 1. Yes", "    2. No"];
    notifyPaneOutput("t1");
    wait(250);
    expect(asking).toBe(true);
  });

  it("reads nothing once told to stop", () => {
    screen.read.mockReturnValue({});
    show("t1");
    show(null);
    expect(asking).toBe(false);
    screen.read.mockClear();
    notifyPaneOutput("t1");
    wait(250);
    expect(screen.read).not.toHaveBeenCalled();
  });

  it("reads a working agent's screen only once it stops drawing", () => {
    show("t1", true);
    screen.read.mockClear().mockReturnValue({});
    for (let i = 0; i < 20; i++) {
      notifyPaneOutput("t1");
      wait(250);
    }
    expect(screen.read).not.toHaveBeenCalled();
    expect(asking).toBe(false);

    wait(250);
    expect(asking).toBe(true);
    expect(screen.read).toHaveBeenCalledTimes(1);
    expect(bridge.AgentAsks.mock.calls).toEqual([["t1"]]);
  });

  it("tells lpm nothing of a question an agent that isn't working asks", () => {
    screen.read.mockReturnValue({});
    show("t1");
    expect(asking).toBe(true);
    expect(bridge.AgentAsks).not.toHaveBeenCalled();
  });

  it("tells lpm nothing of the question just answered, still drawn as the agent starts working", () => {
    screen.read.mockReturnValue({});
    show("t1");
    show("t1", true);
    expect(asking).toBe(true);
    wait(300);
    screen.read.mockReturnValue(null);
    notifyPaneOutput("t1");
    wait(60_000);
    expect(asking).toBe(false);
    expect(bridge.AgentAsks).not.toHaveBeenCalled();
  });

  it("tells lpm nothing of a question answered from here, however long it stays drawn", () => {
    const question = { question: "Which color?", details: [], options: [] };
    screen.read.mockReturnValue(question);
    show("t1");
    noteAnswered("t1", question);
    show("t1", true);
    notifyPaneOutput("t1");
    wait(1500);
    expect(asking).toBe(true);
    expect(bridge.AgentAsks).not.toHaveBeenCalled();
    screen.read.mockReturnValue({ ...question, question: "Which size?" });
    notifyPaneOutput("t1");
    wait(250);
    expect(bridge.AgentAsks).toHaveBeenCalledTimes(1);
  });

  it("tells lpm of a question that stays up once the agent works", () => {
    screen.read.mockReturnValue({});
    show("t1", true);
    wait(500);
    expect(bridge.AgentAsks.mock.calls).toEqual([["t1"]]);
    notifyPaneOutput("t1");
    wait(250);
    expect(bridge.AgentAsks).toHaveBeenCalledTimes(1);
  });

  it("sees a working agent's question go while it draws on", () => {
    screen.read.mockReturnValue({});
    show("t1", true);
    expect(asking).toBe(true);

    screen.read.mockReturnValue(null);
    notifyPaneOutput("t1");
    wait(200);
    notifyPaneOutput("t1");
    wait(50);
    expect(asking).toBe(false);
  });
});
