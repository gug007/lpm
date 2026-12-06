import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { timeoutAt } from "./timeoutAt";

const DAY = 24 * 60 * 60 * 1000;

describe("timeoutAt", () => {
  beforeEach(() => vi.useFakeTimers({ now: 0 }));
  afterEach(() => vi.useRealTimers());

  it("waits past what one timer can", () => {
    const run = vi.fn();
    timeoutAt(40 * DAY, run);
    vi.advanceTimersByTime(30 * DAY);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10 * DAY);
    expect(run).toHaveBeenCalledOnce();
  });

  it("can be called off", () => {
    const run = vi.fn();
    timeoutAt(1000, run)();
    vi.advanceTimersByTime(2000);
    expect(run).not.toHaveBeenCalled();
  });
});
