import { describe, expect, it } from "vitest";
import type { BranchCiLookup } from "../branchCi";
import type { PrCheckState } from "../types";
import { CI_GIVE_UP_MS, readCi, type CiSeen } from "./ci";

function commit(sha: string, ...states: PrCheckState[]): BranchCiLookup {
  return {
    pr: null,
    commit: {
      sha,
      title: "",
      url: "",
      checks: states.map((state, i) => ({ name: `check ${i + 1}`, workflow: "CI", state, url: "" })),
    },
  };
}

const fresh: CiSeen = { seenPending: false };

describe("readCi", () => {
  it("waits while checks run, saying how many are done", () => {
    const r = readCi(fresh, commit("a", "pass", "pending", "pending"), "main", "main", 0);
    expect(r).toEqual({ outcome: "wait", now: "1 of 3 checks done", seen: { seenPending: true, sha: "a" } });
  });

  it("runs once every check passes", () => {
    expect(readCi({ seenPending: true, sha: "a" }, commit("a", "pass", "pass"), "main", "main", 0)).toEqual({
      outcome: "pass",
    });
  });

  it("stops when a check it watched run fails, naming it", () => {
    const r = readCi({ seenPending: true, sha: "a" }, commit("a", "pass", "fail"), "main", "main", 0);
    expect(r).toEqual({ outcome: "fail", reason: "check 2 failed." });
  });

  it("armed after a failure, waits for a new run instead of stopping on the old one", () => {
    const r = readCi(fresh, commit("a", "fail"), "main", "main", 0);
    expect(r.outcome).toBe("wait");
    const rerun = readCi({ seenPending: false, sha: "a" }, commit("a", "pending"), "main", "main", 0);
    expect(rerun.outcome).toBe("wait");
    expect(readCi({ seenPending: true, sha: "a" }, commit("a", "pass"), "main", "main", 0).outcome).toBe("pass");
  });

  it("follows a newer push, not stopping on results left from the last one", () => {
    const r = readCi({ seenPending: true, sha: "a" }, commit("b", "fail"), "main", "main", 0);
    expect(r).toEqual({ outcome: "wait", now: "1 failed · waiting for a new run", seen: { seenPending: false, sha: "b" } });
  });

  it("stops when the checkout moves to another branch", () => {
    expect(readCi(fresh, commit("a", "pending"), "feature", "main", 0)).toEqual({
      outcome: "fail",
      reason: "The checkout moved off main.",
    });
  });

  it("goes by an open pull request's checks", () => {
    const lookup: BranchCiLookup = {
      pr: {
        number: 7,
        url: "",
        state: "OPEN",
        title: "",
        isDraft: false,
        checks: [{ name: "test", workflow: "CI", state: "pending", url: "" }],
      },
      commit: null,
    };
    expect(readCi(fresh, lookup, "main", "main", 0)).toMatchObject({ outcome: "wait", seen: { seenPending: true } });
  });

  it("gives up on checks still running after six hours", () => {
    expect(readCi(fresh, commit("a", "pending"), "main", "main", CI_GIVE_UP_MS).outcome).toBe("fail");
  });
});
