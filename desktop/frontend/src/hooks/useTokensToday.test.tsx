// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ fresh: [] as boolean[], push: null as null | (() => void) }));
vi.mock("../../bridge/commands", () => ({
  AgentUsageMachines: async (_days: number, _machine: string, fresh: boolean) => {
    calls.fresh.push(fresh);
    return { stats: null };
  },
}));
vi.mock("./useAgentLimits", () => ({
  onLimitsChanged: (_host: string | null, callback: () => void) => {
    calls.push = callback;
    return () => {
      calls.push = null;
    };
  },
}));

import { useTokensToday } from "./useTokensToday";

const MINUTE = 60 * 1000;
let root: Root;

function Probe({ enabled }: { enabled: boolean }) {
  useTokensToday(enabled);
  return null;
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  vi.useFakeTimers();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  calls.fresh = [];
  calls.push = null;
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  setHidden(false);
  vi.useRealTimers();
});

describe("useTokensToday", () => {
  it("reads on show and every three minutes while the window shows", async () => {
    await act(async () => root.render(<Probe enabled />));
    expect(calls.fresh).toEqual([false]);
    await act(() => vi.advanceTimersByTimeAsync(6 * MINUTE));
    expect(calls.fresh).toEqual([false, true, true]);
  });

  it("reads nothing while the window is hidden and catches up when it shows", async () => {
    await act(async () => root.render(<Probe enabled />));
    act(() => setHidden(true));
    await act(() => vi.advanceTimersByTimeAsync(30 * MINUTE));
    expect(calls.fresh).toEqual([false]);
    await act(async () => setHidden(false));
    expect(calls.fresh).toEqual([false, true]);
    await act(() => vi.advanceTimersByTimeAsync(3 * MINUTE));
    expect(calls.fresh).toEqual([false, true, true]);
  });

  it("doesn't read again on a quick hide and show", async () => {
    await act(async () => root.render(<Probe enabled />));
    act(() => setHidden(true));
    await act(() => vi.advanceTimersByTimeAsync(20 * 1000));
    await act(async () => setHidden(false));
    expect(calls.fresh).toEqual([false]);
  });

  it("keeps a limits push that came while hidden for when the window shows", async () => {
    await act(async () => root.render(<Probe enabled />));
    act(() => setHidden(true));
    await act(() => vi.advanceTimersByTimeAsync(MINUTE));
    act(() => calls.push?.());
    expect(calls.fresh).toEqual([false]);
    await act(async () => setHidden(false));
    expect(calls.fresh).toEqual([false, true]);
  });

  it("reads on a limits push while shown, at most every thirty seconds", async () => {
    await act(async () => root.render(<Probe enabled />));
    await act(() => vi.advanceTimersByTimeAsync(MINUTE));
    await act(async () => calls.push?.());
    await act(async () => calls.push?.());
    expect(calls.fresh).toEqual([false, true]);
  });

  it("reads nothing while off, as in a collapsed sidebar", async () => {
    await act(async () => root.render(<Probe enabled={false} />));
    await act(() => vi.advanceTimersByTimeAsync(10 * MINUTE));
    expect(calls.fresh).toEqual([]);
    expect(calls.push).toBeNull();
    await act(async () => root.render(<Probe enabled />));
    expect(calls.fresh).toEqual([false]);
  });
});
