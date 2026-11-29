import { describe, expect, it, vi } from "vitest";

vi.mock("../../bridge/commands", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : vi.fn()),
  }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : vi.fn()),
  }));

import { useAppStore } from "./app";

describe("triggerRemoteAction", () => {
  it("opens a phone's new tab behind what is on screen", () => {
    useAppStore.setState({ selected: "other" });
    useAppStore.getState().triggerRemoteAction("proj", null, undefined, undefined, { agent: { agent: "claude" } });
    expect(useAppStore.getState().pendingRemoteActions.at(-1)?.background).toBe(true);
    expect(useAppStore.getState().selected).toBe("other");
  });

  it("puts the project and its new tab on screen when asked for here", () => {
    useAppStore.setState({ selected: "other" });
    useAppStore.getState().triggerRemoteAction("proj", null, undefined, undefined, {
      agent: { agent: "claude" },
      focus: true,
    });
    expect(useAppStore.getState().pendingRemoteActions.at(-1)?.background).toBe(false);
    expect(useAppStore.getState().selected).toBe("proj");
  });

  it("does the same for a confirmed action", () => {
    useAppStore.setState({ selected: "other" });
    useAppStore.getState().triggerRemoteAction("proj", "codex", {}, true, { prompt: "fix it", focus: true });
    expect(useAppStore.getState().pendingRemoteActions.at(-1)?.background).toBe(false);
    expect(useAppStore.getState().selected).toBe("proj");
  });

  it("keeps every run asked for at once, and only the newest on-screen request", () => {
    useAppStore.setState({ selected: "other", pendingRemoteActions: [] });
    const s = useAppStore.getState();
    s.triggerRemoteAction("a", "deploy", {}, true);
    s.triggerRemoteAction("b", "release", {}, true);
    s.triggerRemoteAction("a", "test");
    s.triggerRemoteAction("b", "lint");
    expect(useAppStore.getState().pendingRemoteActions.map((r) => `${r.projectName}:${r.action}`)).toEqual([
      "a:deploy",
      "b:release",
      "b:lint",
    ]);
  });
});
