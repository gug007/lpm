// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { notifyPaneOutput } from "../components/terminal/paneOutput";
import type { AgentHeld } from "./agentHeld";
import { useAgentHeld } from "./useAgentHeld";

const screen = vi.hoisted(() => ({ rows: vi.fn() }));
vi.mock("./agentScreen", () => ({ screenRows: screen.rows }));

const RULE = "─".repeat(40);
const WAITING = [RULE, "❯ ", RULE, "  Continuing at 4am · esc to cancel"];
const IDLE = [RULE, "❯ ", RULE, "  ? for shortcuts"];

let root: Root;
let held: AgentHeld | null;

function Probe({ watching }: { watching: boolean }) {
  held = useAgentHeld("t1", watching);
  return null;
}

const show = (watching: boolean) => act(() => root.render(<Probe watching={watching} />));
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  screen.rows.mockReset().mockReturnValue(WAITING);
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

it("reads the screen again once the terminal draws, and never while nothing is drawn", () => {
  show(true);
  expect(held).toEqual({ kind: "limit", when: "at 4am" });
  screen.rows.mockClear().mockReturnValue(IDLE);
  wait(60_000);
  expect(screen.rows).not.toHaveBeenCalled();

  for (let i = 0; i < 5; i++) notifyPaneOutput("t1");
  wait(500);
  expect(screen.rows).toHaveBeenCalledTimes(1);
  expect(held).toBeNull();
});

it("reads nothing once told to stop", () => {
  show(true);
  show(false);
  expect(held).toBeNull();
  screen.rows.mockClear();
  notifyPaneOutput("t1");
  wait(500);
  expect(screen.rows).not.toHaveBeenCalled();
});
