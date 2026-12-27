import { describe, expect, it } from "vitest";
import { makeTerminal, type TabFork } from "../../paneTree";
import { forkPlace } from "./forkPlace";

const tab = (id: string, opts: { pinned?: boolean; forkOf?: Partial<TabFork>; resumeCmd?: string } = {}) =>
  makeTerminal(id, id, {
    historyKey: `key-${id}`,
    pinned: opts.pinned,
    resumeCmd: opts.resumeCmd,
    forkOf: opts.forkOf && { label: "Claude", at: 1, ...opts.forkOf },
  });

describe("forkPlace", () => {
  it("is right of the original", () => {
    expect(forkPlace([tab("a"), tab("b"), tab("c")], "a")).toBe(1);
  });

  it("is after the forks already there, and theirs", () => {
    const tabs = [
      tab("a"),
      tab("fork-1", { forkOf: { tab: "key-a" } }),
      tab("fork-1-1", { forkOf: { tab: "key-fork-1" } }),
      tab("fork-2", { forkOf: { tab: "key-a" } }),
      tab("b"),
    ];
    expect(forkPlace(tabs, "a")).toBe(4);
    expect(forkPlace(tabs, "fork-1")).toBe(3);
  });

  it("knows a fork made before lpm noted its tab by the session it branched from", () => {
    const tabs = [
      tab("a", { resumeCmd: "claude --resume 0b8f1f0a-3f1b-4b5e-9a55-0d1c2b3a4f5e" }),
      tab("fork-1", { forkOf: { from: "0b8f1f0a-3f1b-4b5e-9a55-0d1c2b3a4f5e" } }),
      tab("other", { forkOf: { from: "another" } }),
    ];
    expect(forkPlace(tabs, "a")).toBe(2);
  });

  it("is the first place after the pinned tabs for a pinned original", () => {
    const tabs = [tab("a", { pinned: true }), tab("b", { pinned: true }), tab("c")];
    expect(forkPlace(tabs, "a")).toBe(2);
    expect(forkPlace([tabs[0], tabs[1], tab("fork-1", { forkOf: { tab: "key-a" } }), tabs[2]], "a")).toBe(3);
  });

  it("has no place for a tab that is gone", () => {
    expect(forkPlace([tab("a")], "b")).toBeNull();
  });
});
