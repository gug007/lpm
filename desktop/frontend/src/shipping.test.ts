import { describe, expect, it } from "vitest";
import { shippingOf } from "./shipping";
import { fixLoopKey } from "./store/ciFixLoop";
import type { CiFixLoop, PrCheckState, PrMergeWatch, PullRequestInfo } from "./types";

const pr = (...states: PrCheckState[]): PullRequestInfo => ({
  number: 42,
  url: "",
  title: "Add retries",
  state: "OPEN",
  isDraft: false,
  checks: states.map((state) => ({ name: state, workflow: "CI", state, url: "" })),
});
const loop = (over: Partial<CiFixLoop>): CiFixLoop => ({
  project: "api",
  agent: "Claude Code",
  branch: "retries",
  round: 0,
  maxRounds: 3,
  state: "watching",
  sha: "7c41e2a",
  detail: "",
  progress: 0,
  ...over,
});
const watch = (over: Partial<PrMergeWatch> = {}): PrMergeWatch => ({
  path: "/p",
  number: 42,
  title: "Add retries",
  method: "squash",
  deleteBranch: true,
  bypass: false,
  state: "waiting",
  deletedBranch: false,
  ...over,
});

describe("shippingOf", () => {
  it("says what happens next at each step", () => {
    const at = (l: Partial<CiFixLoop>, merges = true) =>
      shippingOf(pr("pending"), "retries", { loop: loop(l), watch: merges ? watch() : undefined });
    expect(at({})).toEqual({
      kind: "checks",
      title: "Checks running",
      detail: "Claude Code fixes any that fail, up to 3 rounds. Merges when they pass.",
    });
    expect(at({}, false)?.detail).toBe("Claude Code fixes any that fail, up to 3 rounds.");
    expect(at({ state: "starting", round: 1, detail: "Opening the Claude Code tab…" })).toEqual({
      kind: "fixing",
      title: "Fixing, round 1 of 3",
      detail: "Opening the Claude Code tab. Merges when the checks pass.",
    });
    expect(at({ state: "fixing", round: 2, detail: "Claude Code is fixing 7c41e2a" })?.title).toBe("Fixing, round 2 of 3");
    expect(at({ round: 2, detail: "Claude Code pushed 9e7d031 · watching the new run" })?.title).toBe(
      "Checks running, round 2 of 3",
    );
    expect(shippingOf(pr("pending"), "retries", { watch: watch() })?.kind).toBe("merge");
  });

  it("says why it is stuck until the checks move on or the note is taken off", () => {
    const stopped = loop({ state: "stopped", round: 3, detail: "CI still fails after 3 rounds. #42 wasn't merged." });
    expect(shippingOf(pr("fail"), "retries", { loop: stopped })).toEqual({
      kind: "stuck",
      title: "Stuck",
      detail: stopped.detail,
    });
    expect(shippingOf(pr("pending"), "retries", { loop: stopped })).toBeNull();
    expect(shippingOf(pr("fail"), "retries", { loop: stopped, dismissed: fixLoopKey(stopped) })).toBeNull();
    expect(shippingOf(pr("pending"), "retries", { loop: stopped, unfinished: fixLoopKey(stopped) })?.kind).toBe("stuck");
    expect(shippingOf(pr("pass"), "retries", { loop: stopped, unfinished: fixLoopKey(stopped) })).toBeNull();
    const failed = watch({ state: "stopped", reason: "test failed.", fixPrompt: "Fix test" });
    expect(shippingOf(pr("fail"), "retries", { stopped: failed })?.detail).toBe("test failed.");
    expect(shippingOf(pr("pass"), "retries", { stopped: failed })).toBeNull();
    const review = watch({ state: "stopped", reason: "A review is required before merging." });
    expect(shippingOf(pr("pass"), "retries", { stopped: review })?.kind).toBe("stuck");
  });

  it("leaves out another branch's fixing, another pull request's merge and one that is over", () => {
    expect(shippingOf(pr("pending"), "main", { loop: loop({}) })).toBeNull();
    expect(shippingOf(pr("pending"), "retries", { watch: watch({ number: 7 }) })).toBeNull();
    expect(shippingOf({ ...pr("pass"), state: "MERGED" }, "retries", { watch: watch() })).toBeNull();
    expect(shippingOf(pr("pass"), "retries", { loop: loop({ state: "passed" }) })).toBeNull();
  });
});
