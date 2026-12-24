import { describe, expect, it, vi } from "vitest";
import { createPickLoads } from "./composerPickLoads";

function pick() {
  let land!: (landed: boolean) => void;
  const landed = new Promise<boolean>((resolve) => (land = resolve));
  return { landed, land };
}

const landing = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("createPickLoads", () => {
  it("leaves a prompt that loads nothing to go at once", () => {
    const go = vi.fn();
    expect(createPickLoads().holds("p", go)).toBe(false);
    expect(go).not.toHaveBeenCalled();
  });

  it("holds a send until every pick is in, then lets the next one go at once", async () => {
    const loads = createPickLoads();
    const issue = pick();
    const diff = pick();
    loads.add("p", issue.landed);
    loads.add("p", diff.landed);
    const go = vi.fn();
    expect(loads.holds("p", go)).toBe(true);
    issue.land(true);
    await landing();
    expect(go).not.toHaveBeenCalled();
    diff.land(true);
    await landing();
    expect(go.mock.calls).toEqual([[true]]);
    expect(loads.holds("p", go)).toBe(false);
  });

  it("sends once however often ↵ is pressed", async () => {
    const loads = createPickLoads();
    const issue = pick();
    loads.add("p", issue.landed);
    const go = vi.fn();
    loads.holds("p", go);
    loads.holds("p", go);
    issue.land(true);
    await landing();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("says when a pick couldn't be read", async () => {
    const loads = createPickLoads();
    const issue = pick();
    const broken = Promise.reject<boolean>(new Error("offline"));
    loads.add("p", issue.landed);
    loads.add("q", broken);
    const go = vi.fn();
    loads.holds("p", go);
    loads.holds("q", go);
    issue.land(false);
    await landing();
    expect(go.mock.calls).toEqual([[false], [false]]);
    expect(loads.holds("p", go)).toBe(false);
  });

  it("holds only the prompt the pick went into", () => {
    const loads = createPickLoads();
    loads.add("p", pick().landed);
    expect(loads.holds("q", vi.fn())).toBe(false);
  });
});
