import { describe, expect, it } from "vitest";
import { checkProgress, checkTimeText, roughDuration } from "./checkTimes";
import type { PrCheck } from "./types";

const at = Date.parse("2026-12-24T12:00:00Z");
const check = (over: Partial<PrCheck>): PrCheck => ({ name: "test", workflow: "CI", state: "pending", url: "", ...over });

describe("checkTimeText", () => {
  const running = check({ startedAt: "2026-12-24T11:58:40Z" });

  it("sets a running check's time against its usual one", () => {
    expect(checkTimeText(running, at, 118)).toBe("1m 20s, usually 2m");
    expect(checkTimeText(running, at)).toBe("1m 20s");
    expect(checkTimeText(check({}), at, 118)).toBe("Waiting");
  });

  it("says how long a finished one took", () => {
    const times = { startedAt: "2026-12-24T11:58:40Z", completedAt: "2026-12-24T11:59:02.400Z" };
    expect(checkTimeText(check({ state: "pass", ...times }), at)).toBe("Passed in 22s");
    expect(checkTimeText(check({ state: "fail", ...times }), at)).toBe("Failed after 22s");
    expect(checkTimeText(check({ state: "pass", startedAt: times.startedAt }), at)).toBe("");
    expect(checkTimeText(check({ state: "skipped" }), at)).toBe("Skipped");
  });
});

it("fills a running check's bar, but never all the way", () => {
  const running = check({ startedAt: "2026-12-24T11:59:00Z" });
  expect(checkProgress(running, at, 120)).toBe(0.5);
  expect(checkProgress(running, at, 30)).toBe(0.95);
  expect(checkProgress(running, at)).toBeNull();
  expect(checkProgress(check({ state: "pass", startedAt: "2026-12-24T11:59:00Z" }), at, 120)).toBeNull();
});

it("rounds a usual time to what's worth reading", () => {
  expect([3, 22, 59, 118, 185, 3900].map(roughDuration)).toEqual(["5s", "20s", "55s", "2m", "3m", "1h 5m"]);
});
