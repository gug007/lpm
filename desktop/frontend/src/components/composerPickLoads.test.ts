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
    loads.add("p", issue.landed, () => true);
    loads.add("p", diff.landed, () => true);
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
    loads.add("p", issue.landed, () => true);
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
    loads.add("p", issue.landed, () => true);
    loads.add("q", broken, () => true);
    const go = vi.fn();
    loads.holds("p", go);
    loads.holds("q", go);
    issue.land(false);
    await landing();
    expect(go.mock.calls).toEqual([[false], [false]]);
    expect(loads.holds("p", go)).toBe(false);
  });

  it("lets a send go at once when the pick was deleted while it loaded", async () => {
    const loads = createPickLoads();
    const issue = pick();
    loads.add("p", issue.landed, () => false);
    const go = vi.fn();
    expect(loads.holds("p", go)).toBe(false);
    issue.land(false);
    await landing();
    expect(go).not.toHaveBeenCalled();
  });

  it("waits only for the picks still in the prompt", async () => {
    const loads = createPickLoads();
    const deleted = pick();
    const diff = pick();
    loads.add("p", deleted.landed, () => false);
    loads.add("p", diff.landed, () => true);
    const go = vi.fn();
    expect(loads.holds("p", go)).toBe(true);
    diff.land(true);
    await landing();
    expect(go.mock.calls).toEqual([[true]]);
  });

  it("drops the send that waited once the pick is deleted and ↵ pressed again", async () => {
    const loads = createPickLoads();
    const issue = pick();
    let there = true;
    loads.add("p", issue.landed, () => there);
    const first = vi.fn();
    expect(loads.holds("p", first)).toBe(true);
    there = false;
    expect(loads.holds("p", vi.fn())).toBe(false);
    issue.land(false);
    await landing();
    expect(first).not.toHaveBeenCalled();
  });

  it("holds only the prompt the pick went into", () => {
    const loads = createPickLoads();
    loads.add("p", pick().landed, () => true);
    expect(loads.holds("q", vi.fn())).toBe(false);
  });
});
