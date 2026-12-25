import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useChecksRequest } from "./checksRequest";
import { useGitRequest } from "./gitRequest";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("asking for the checks menu", () => {
  const { ask, take } = useChecksRequest.getState();

  it("is taken once, by the project it's for", () => {
    ask("/p/web");
    expect(take("/p/api")).toBe(false);
    expect(take("/p/web")).toBe(true);
    expect(take("/p/web")).toBe(false);
  });

  it("goes stale, so a menu never opens long after the click", () => {
    ask("/p/web");
    vi.advanceTimersByTime(6000);
    expect(take("/p/web")).toBe(false);
  });
});

describe("asking for a Git dialog", () => {
  it("is taken once, and the same ask counts again", () => {
    const { ask, take } = useGitRequest.getState();
    const target = { name: "web", path: "/p/web", kind: "commit" as const };
    ask(target);
    const first = useGitRequest.getState().request?.seq;
    expect(take()).toEqual(target);
    expect(take()).toBeNull();
    ask(target);
    expect(useGitRequest.getState().request?.seq).not.toBe(first);
    take();
  });
});
