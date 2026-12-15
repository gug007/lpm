// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const asked = vi.hoisted(() => ({ count: 0 }));
vi.mock("../../bridge/commands", () => ({
  DetectServicePorts: async () => {
    asked.count += 1;
    return [{ service: "web", ports: [3000] }];
  },
}));

import { useServicePorts } from "./useServicePorts";

let root: Root;
let seen: Record<string, number[]> = {};

function Probe({ running }: { running: boolean }) {
  seen = useServicePorts("shop", running, "web");
  return null;
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  vi.useFakeTimers();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  asked.count = 0;
  seen = {};
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  setHidden(false);
  vi.useRealTimers();
});

describe("useServicePorts", () => {
  it("asks every few seconds while the window shows", async () => {
    await act(async () => root.render(<Probe running />));
    expect(asked.count).toBe(1);
    expect(seen).toEqual({ web: [3000] });
    await act(() => vi.advanceTimersByTimeAsync(9000));
    expect(asked.count).toBe(4);
  });

  it("stops while the window is hidden and asks again the moment it shows", async () => {
    await act(async () => root.render(<Probe running />));
    act(() => setHidden(true));
    await act(() => vi.advanceTimersByTimeAsync(30000));
    expect(asked.count).toBe(1);
    await act(async () => setHidden(false));
    expect(asked.count).toBe(2);
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(asked.count).toBe(3);
  });

  it("waits for a window that opens hidden to show", async () => {
    setHidden(true);
    await act(async () => root.render(<Probe running />));
    expect(asked.count).toBe(0);
    await act(async () => setHidden(false));
    expect(asked.count).toBe(1);
  });

  it("asks nothing for a stopped project", async () => {
    await act(async () => root.render(<Probe running={false} />));
    await act(() => vi.advanceTimersByTimeAsync(9000));
    expect(asked.count).toBe(0);
    expect(seen).toEqual({});
  });
});
