import { describe, expect, it } from "vitest";
import { conflictSides } from "./conflictSides";

const shorts = (source: string, target: string, more = {}) => {
  const { keep, take } = conflictSides({ source, ...more }, target);
  return [keep.short, take.short];
};

describe("the two sides of a conflict", () => {
  it("go by the last part of their branches", () => {
    expect(shorts("main", "feat/billing-flow")).toEqual(["billing-flow", "main"]);
    const { keep, take } = conflictSides({ source: "main" }, "feat/billing-flow");
    expect([keep.name, keep.side]).toEqual(["feat/billing-flow", "ours"]);
    expect([take.name, take.side]).toEqual(["main", "theirs"]);
  });

  it("stay apart when both end the same", () => {
    expect(shorts("origin/main", "main")).toEqual(["main", "origin/main"]);
    expect(shorts("origin/feat/login", "feat/login")).toEqual(["login", "origin/login"]);
    expect(shorts("fix/login", "feat/login")).toEqual(["feat/login", "fix/login"]);
    expect(shorts("main", "main")).toEqual(["local main", "remote main"]);
  });

  it("shorten a long name in the middle", () => {
    expect(shorts("main", "exp/data-loading-pipeline-v3")[0]).toBe("data-loa…pipeline-v3");
  });

  it("swap in a rebase, where Git calls the branch's own commits theirs", () => {
    const { keep, take } = conflictSides({ source: "origin/feat", branch: "feat", rebasing: true }, "");
    expect(keep).toEqual({ side: "theirs", name: "feat", short: "feat" });
    expect(take).toEqual({ side: "ours", name: "origin/feat", short: "origin/feat" });
  });

  it("say what they can when the other side has no name", () => {
    expect(shorts("", "main")).toEqual(["main", "incoming"]);
  });
});
