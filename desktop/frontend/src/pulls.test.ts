import { describe, expect, it } from "vitest";
import { checksLabel } from "./prChecks";
import { groupPulls, openCommentsLabel, pullChecks, reviewsWaiting, type ProjectPull } from "./pulls";

const pull = (number: number, extra: Partial<ProjectPull> = {}): ProjectPull => ({
  number,
  title: `Change ${number}`,
  url: `https://github.com/o/r/pull/${number}`,
  author: "maria",
  branch: `feat/${number}`,
  isDraft: false,
  fromFork: false,
  createdAt: 1_776_157_200,
  checks: { failed: 0, pending: 0, passed: 0 },
  openComments: 0,
  reviewRequested: false,
  mine: false,
  checkedOutIn: null,
  ...extra,
});

describe("groupPulls", () => {
  it("lists each pull request once, reviews first, and leaves out an empty group", () => {
    const all = [pull(64), pull(57, { reviewRequested: true }), pull(42, { mine: true }), pull(33)];
    expect(groupPulls(all).map((g) => [g.label, g.rows.map((r) => r.pull.number)])).toEqual([
      ["Waiting for your review", [57]],
      ["Yours", [42]],
      ["Everyone else's", [64, 33]],
    ]);
    expect(groupPulls([pull(64)]).map((g) => g.id)).toEqual(["others"]);
    expect(groupPulls([])).toEqual([]);
  });

  it("nests one under the one it's built on in its own group only", () => {
    const on = (number: number, extra: Partial<ProjectPull> = {}) => ({ stack: { place: 2, of: 2, on: number, base: `feat/${number}` }, ...extra });
    const all = [
      pull(63, on(42)),
      pull(62, on(61, { reviewRequested: true })),
      pull(61, { reviewRequested: true }),
      pull(43, on(42, { mine: true })),
      pull(42, { mine: true }),
    ];
    expect(groupPulls(all).map((g) => [g.id, g.rows.map((r) => [r.pull.number, r.depth])])).toEqual([
      ["review", [[61, 0], [62, 1]]],
      ["mine", [[42, 0], [43, 1]]],
      ["others", [[63, 0]]],
    ]);
  });
});

describe("a pull request's facts", () => {
  it("says the worst its checks have come to, and nothing without any", () => {
    const label = (checks: ProjectPull["checks"]) => {
      const summary = pullChecks(pull(1, { checks }));
      return summary && checksLabel(summary);
    };
    expect(label({ failed: 1, pending: 2, passed: 3 })).toBe("1 failing");
    expect(label({ failed: 0, pending: 2, passed: 3 })).toBe("2 running");
    expect(label({ failed: 0, pending: 0, passed: 3 })).toBe("Checks passed");
    expect(label({ failed: 0, pending: 0, passed: 0 })).toBeNull();
  });

  it("counts open comments and reviews waiting", () => {
    expect(openCommentsLabel(1)).toBe("1 open comment");
    expect(openCommentsLabel(2)).toBe("2 open comments");
    const pulls = [pull(57, { reviewRequested: true }), pull(42, { mine: true })];
    expect(reviewsWaiting({ problem: null, pulls, total: 2, canCheckOut: true })).toBe(1);
    expect(reviewsWaiting(undefined)).toBe(0);
  });
});
