// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { notifyPaneOutput } from "../components/terminal/paneOutput";
import { useScreenAsk } from "./useScreenAsk";

const screen = vi.hoisted(() => ({ read: vi.fn(), rows: [] as string[] }));
vi.mock("../agentDialogScreen", () => ({ readAgentDialog: screen.read }));
vi.mock("./agentScreen", () => ({ screenRows: () => screen.rows }));

let root: Root;
let asking: boolean;

function Probe({ terminalId }: { terminalId: string | null }) {
  asking = useScreenAsk(terminalId);
  return null;
}

const show = (terminalId: string | null) => act(() => root.render(<Probe terminalId={terminalId} />));
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  screen.read.mockReset().mockReturnValue(null);
  screen.rows = [];
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

describe("useScreenAsk", () => {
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
});
