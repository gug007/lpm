// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const term = vi.hoisted(() => ({
  rows: [] as string[],
  typed: [] as string[],
  delivering: false,
  heard: new Map<string, (key: string) => void>(),
  reads: 0,
}));
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: (name: string, heard: (key: string) => void) => {
    term.heard.set(name, heard);
    return () => term.heard.delete(name);
  },
}));
vi.mock("../../conversation/agentScreen", () => ({
  screenRows: () => {
    term.reads += 1;
    return term.rows;
  },
  isDelivering: () => term.delivering,
}));
vi.mock("../InteractivePane", () => {
  let drawn: string[] | undefined;
  let at = 0;
  return {
    interactivePaneOutputAt: () => {
      if (drawn !== term.rows) at += 1;
      drawn = term.rows;
      return at;
    },
  };
});
vi.mock("../../terminal-io", () => ({ sendTerminalInput: async (_id: string, data: string) => void term.typed.push(data) }));

import { driving } from "../../conversation/driving";
import { useUncoverQuestion } from "./useUncoverQuestion";

const VIEW = ["⏺ Done", "  Showing detailed transcript · ctrl+o to toggle · ctrl+e to show all"];
const settings = (hint: string) => ["▔".repeat(80), "  Settings  Status   Config   Usage", "", `  ${hint}`];
const SEARCHING = settings("↓ to navigate · ↑ to switch tabs · esc to go back");
const SETTINGS = settings("↑/↓ to navigate · space to toggle · / to search · esc to close");
const RULE = "─".repeat(80);
const HELD = [
  "Claude has a question for you. It shows once you send or clear what you're",
  "typing.",
  "",
  RULE,
  "❯ half a thought",
  RULE,
];
let root: Root;
let clock = Date.now();
let id = 0;
function Card({ waits }: { waits: boolean }) {
  useUncoverQuestion(`t${id}`, waits);
  return null;
}
const show = (waits: boolean) => act(() => root.render(<Card waits={waits} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  vi.setSystemTime((clock += 60_000));
  Object.assign(term, { rows: VIEW, typed: [], delivering: false });
  id += 1;
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

it("leaves the view once, also when the wait is told again before Claude has drawn", () => {
  show(true);
  show(false);
  show(true);
  vi.advanceTimersByTime(1000);
  expect(term.typed).toEqual(["\x0f"]);
  term.rows = ["❯ 1. Red"];
  vi.advanceTimersByTime(4000);
  expect(term.typed).toEqual(["\x0f"]);
});

it("tries again when the view stays, or comes back", () => {
  show(true);
  vi.advanceTimersByTime(2000);
  expect(term.typed).toEqual(["\x0f", "\x0f"]);
});

it("leaves the view alone with nothing to answer, and a screen without it", () => {
  show(false);
  vi.advanceTimersByTime(2000);
  term.rows = ["> "];
  show(true);
  vi.advanceTimersByTime(2000);
  expect(term.typed).toEqual([]);
});

it("reads a screen that hides nothing once, until it's drawn again", () => {
  term.rows = ["> "];
  show(true);
  term.reads = 0;
  vi.advanceTimersByTime(20_000);
  expect(term.reads).toBe(0);
  term.rows = VIEW;
  vi.advanceTimersByTime(1000);
  expect(term.typed).toEqual(["\x0f"]);
});

it("closes the settings from the page they are open on", () => {
  term.rows = SEARCHING;
  show(true);
  vi.advanceTimersByTime(1000);
  term.rows = SETTINGS;
  vi.advanceTimersByTime(1000);
  expect(term.typed).toEqual(["\x1b", "\x1b"]);
});

it("never presses Esc again on a screen that hasn't changed, where it could reach the question", () => {
  term.rows = SETTINGS;
  show(true);
  vi.advanceTimersByTime(20_000);
  expect(term.typed).toEqual(["\x1b"]);
});

it("puts unsent text away for the question behind it, once", () => {
  term.rows = HELD;
  show(true);
  vi.advanceTimersByTime(20_000);
  expect(term.typed).toEqual(["\x13"]);
});

it("leaves the panel lpm opened itself to lpm, which reads and closes it", async () => {
  term.rows = SETTINGS;
  let done = () => {};
  const read = driving(`t${id}`, () => new Promise<void>((resolve) => (done = resolve)));
  show(true);
  vi.advanceTimersByTime(5000);
  expect(term.typed).toEqual([]);
  done();
  await read;
  vi.advanceTimersByTime(1000);
  expect(term.typed).toEqual(["\x1b"]);
});

it("leaves a message lpm is still typing in the box, whose Enter shows the question", () => {
  Object.assign(term, { rows: HELD, delivering: true });
  show(true);
  vi.advanceTimersByTime(2000);
  expect(term.typed).toEqual([]);
});

it("leaves it to the Mac, which pressed the key for a phone and is waiting for Claude to draw", () => {
  term.rows = ["> "];
  show(true);
  term.rows = SETTINGS;
  term.heard.get(`pty-uncover-t${id}`)!("\x1b");
  vi.advanceTimersByTime(20_000);
  expect(term.typed).toEqual([]);
  act(() => root.render(null));
  expect(term.heard.size).toBe(0);
});
