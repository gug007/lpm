import { afterEach, expect, it, vi } from "vitest";
import { keptRequests } from "./keptRequests";

afterEach(() => vi.useRealTimers());

it("says one waits until it's taken or a minute has gone by", () => {
  vi.useFakeTimers();
  const asked = keptRequests<string>();
  expect(asked.has("s")).toBe(false);
  asked.set("s", "retry");
  expect([asked.has("s"), asked.has("other")]).toEqual([true, false]);
  expect(asked.take("s")).toBe("retry");
  expect(asked.has("s")).toBe(false);
  asked.set("s", "retry");
  vi.advanceTimersByTime(60_000);
  expect(asked.has("s")).toBe(false);
  expect(asked.take("s")).toBeNull();
});
