import { describe, expect, it } from "vitest";
import { applyCloneProgress, clonePercent, countLabel, type CloneProgressEvent } from "./cloneProgress";

const event = (over: Partial<CloneProgressEvent>): CloneProgressEvent => ({
  id: "c1",
  phase: "receiving",
  percent: null,
  done: null,
  total: null,
  size: null,
  speed: null,
  finished: false,
  ...over,
});

describe("applyCloneProgress", () => {
  it("keeps the downloaded size after receiving and drops the speed", () => {
    const receiving = applyCloneProgress(
      null,
      event({ percent: 62, done: 765, total: 1234, size: "812.00 MiB", speed: "18.00 MiB/s" }),
    );
    expect(receiving).toMatchObject({ percent: 62, size: "812.00 MiB", speed: "18.00 MiB/s" });
    const resolving = applyCloneProgress(receiving, event({ phase: "resolving", percent: 10, done: 4, total: 40 }));
    expect(resolving).toMatchObject({ phase: "resolving", percent: 10, size: "812.00 MiB", speed: null });
  });

  it("drops the speed once a phase is done", () => {
    const done = applyCloneProgress(
      null,
      event({ percent: 100, size: "1.20 GiB", speed: "18.00 MiB/s", finished: true }),
    );
    expect(done).toMatchObject({ size: "1.20 GiB", speed: null, finished: true });
  });

  it("never goes back to an earlier phase", () => {
    const resolving = applyCloneProgress(null, event({ phase: "resolving", percent: 50 }));
    expect(applyCloneProgress(resolving, event({ phase: "counting", percent: 100 }))).toBe(resolving);
  });
});

describe("clonePercent", () => {
  const at = (over: Partial<CloneProgressEvent>) => clonePercent(applyCloneProgress(null, event(over)));

  it("goes from 0 to 100 once, over all of git's phases", () => {
    expect(clonePercent(null)).toBeNull();
    expect(at({ phase: "counting", percent: null })).toBe(0);
    expect(at({ phase: "receiving", percent: 0 })).toBe(5);
    expect(at({ phase: "receiving", percent: 50 })).toBe(42);
    expect(at({ phase: "resolving", percent: 0 })).toBe(80);
    expect(at({ phase: "checkout", percent: 100, finished: true })).toBe(100);
  });

  it("ignores a phase this build doesn't know", () => {
    expect(at({ phase: "verifying" as CloneProgressEvent["phase"], percent: 50 })).toBeNull();
  });
});

describe("countLabel", () => {
  it("names the phase's unit", () => {
    const label = (over: Partial<CloneProgressEvent>) => countLabel(applyCloneProgress(null, event(over))!);
    expect(label({ done: 765, total: 1234 })).toBe("765 / 1,234 objects");
    expect(label({ phase: "counting", done: 424499 })).toBe("424,499 objects");
    expect(label({ phase: "checkout", done: 3, total: 9 })).toBe("3 / 9 files");
    expect(label({})).toBeNull();
  });
});
