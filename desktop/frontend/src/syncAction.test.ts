import { describe, expect, it } from "vitest";
import { syncAction } from "./syncAction";

describe("syncAction", () => {
  it("names what the click will do", () => {
    expect(syncAction(2, 0)).toEqual({ kind: "push", label: "Push 2", short: "2", title: "Push 2 commits" });
    expect(syncAction(0, 1)).toEqual({ kind: "pull", label: "Pull 1", short: "1", title: "Pull 1 commit" });
    expect(syncAction(2, 3)).toEqual({ kind: "sync", label: "Sync", short: "", title: "Pull 3 commits, then push 2" });
  });

  it("offers nothing when the branch is level", () => {
    expect(syncAction(0, 0)).toBeNull();
  });
});
