import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hearStorageFull, useTerminalStorageFull } from "./terminalStorageFull";

const FULL = "cp: out.bin: No space left on device\r\n";
const heard = (id: string) => !!useTerminalStorageFull.getState().heard[id];
let id = "";
let tests = 0;

beforeEach(() => {
  vi.useFakeTimers();
  id = `tab-${++tests}`;
});
afterEach(() => vi.useRealTimers());

describe("terminals that say the disk is full", () => {
  it("marks only the one that said so", () => {
    hearStorageFull(id)(FULL);
    hearStorageFull("other")("all good\r\n");
    expect(heard(id)).toBe(true);
    expect(heard("other")).toBe(false);
  });

  it("changes nothing when the same one says it again", () => {
    const hear = hearStorageFull(id);
    hear(FULL);
    const before = useTerminalStorageFull.getState().heard;
    hear(FULL);
    expect(useTerminalStorageFull.getState().heard).toBe(before);
  });

  it("stays quiet for half an hour once closed", () => {
    const hear = hearStorageFull(id);
    hear(FULL);
    useTerminalStorageFull.getState().dismiss(id);
    vi.advanceTimersByTime(29 * 60_000);
    hear(FULL);
    expect(heard(id)).toBe(false);
    vi.advanceTimersByTime(2 * 60_000);
    hear(FULL);
    expect(heard(id)).toBe(true);
  });

  it("listens again soon after there was room", () => {
    const hear = hearStorageFull(id);
    hear(FULL);
    useTerminalStorageFull.getState().settle(id);
    hear(FULL);
    expect(heard(id)).toBe(false);
    vi.advanceTimersByTime(11_000);
    hear(FULL);
    expect(heard(id)).toBe(true);
  });

  it("forgets a terminal that is gone", () => {
    hearStorageFull(id)(FULL);
    useTerminalStorageFull.getState().forget(id);
    expect(heard(id)).toBe(false);
  });
});
