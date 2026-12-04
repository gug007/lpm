import { describe, expect, it } from "vitest";
import { reviewHover, reviewLabel } from "./prReview";
import type { PrReview } from "./types";

const review = (over: Partial<PrReview>): PrReview => ({
  state: "approved",
  approvedBy: [],
  changesBy: [],
  waitingOn: [],
  ...over,
});

describe("reviewHover", () => {
  it("puts the verdict's own line first and names the rest", () => {
    expect(reviewHover(review({ approvedBy: ["anna"], waitingOn: ["mark", "sam"] }))).toBe(
      "Approved by anna\nWaiting on mark, sam",
    );
    expect(reviewHover(review({ state: "changes", approvedBy: ["anna"], changesBy: ["mark"] }))).toBe(
      "Changes requested by mark\nApproved by anna",
    );
  });

  it("says the verdict when nobody is named for it", () => {
    expect(reviewHover(review({ state: "waiting", approvedBy: ["anna"] }))).toBe("Waiting for review\nApproved by anna");
    expect(reviewHover(review({ state: "waiting" }))).toBe("Waiting for review");
    expect(reviewLabel(review({ state: "changes" }))).toBe("Changes requested");
  });
});
