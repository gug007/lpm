// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useToday } from "./useToday";

let root: Root;
let days: number[];
const day = (date: number) => new Date(2026, 11, date).getTime();

function Probe() {
  const today = useToday();
  if (days.at(-1) !== today) days.push(today);
  return null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ now: new Date(2026, 11, 27, 23, 50) });
  days = [];
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
});

afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("turns over at midnight, each night", () => {
  act(() => vi.advanceTimersByTime(9 * 60_000));
  expect(days).toEqual([day(27)]);
  act(() => vi.advanceTimersByTime(60_000));
  expect(days).toEqual([day(27), day(28)]);
  act(() => vi.advanceTimersByTime(24 * 60 * 60_000));
  expect(days).toEqual([day(27), day(28), day(29)]);
});

it("waits for nothing while the window is hidden, and catches up on its return", () => {
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  expect(vi.getTimerCount()).toBe(0);
  vi.setSystemTime(new Date(2026, 11, 28, 9));
  hidden.mockReturnValue(false);
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  expect(days).toEqual([day(27), day(28)]);
});
