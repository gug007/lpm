import { afterEach, expect, it, vi } from "vitest";
import { newsOpened, newsShown, openNews, useAgentNews } from "./agentNews";

afterEach(() => vi.useRealTimers());

it("waits for the tab's chat until it's shown or a minute has gone by", () => {
  vi.useFakeTimers();
  const waits = (tab: string) => newsOpened(useAgentNews.getState(), tab);
  expect(waits("t")).toBe(false);
  openNews("t");
  expect([waits("t"), waits("other")]).toEqual([true, false]);
  newsShown();
  expect(waits("t")).toBe(false);
  openNews("t");
  vi.advanceTimersByTime(60_000);
  expect(waits("t")).toBe(false);
});
