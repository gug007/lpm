import { describe, expect, it } from "vitest";
import { keepTitle } from "./composerTitle";

const TODO = "Stripe webhook retries\ncalls fail when postgres is busy, retry 3 times";

describe("keepTitle", () => {
  it("puts the title back over a rewrite that replaced it", () => {
    const rewrite = "Update the Stripe webhook handler to retry failed operations.\n\n- Retry 3 times.";
    expect(keepTitle(TODO, rewrite)).toBe(`Stripe webhook retries\n${rewrite}`);
  });

  it("leaves a rewrite that kept the title alone", () => {
    const rewrite = "Stripe webhook retries\n\nRetry failed calls 3 times with backoff.";
    expect(keepTitle(TODO, rewrite)).toBe(rewrite);
  });

  it("restores a title the rewrite only dressed up", () => {
    expect(keepTitle(TODO, "# Stripe Webhook Retries.\n\nRetry 3 times.")).toBe("Stripe webhook retries\n\nRetry 3 times.");
    expect(keepTitle(TODO, "**Stripe webhook retries**\nRetry 3 times.")).toBe("Stripe webhook retries\nRetry 3 times.");
  });

  it("keeps a to-do that is only a title as the first line", () => {
    const rewrite = "Investigate and fix the login redirect loop in Safari. Reproduce the issue first.";
    expect(keepTitle("Fix the login redirect loop on Safari", rewrite)).toBe(`Fix the login redirect loop on Safari\n${rewrite}`);
  });

  it("reads the title past leading blank lines", () => {
    expect(keepTitle("\n\n  Rotate tokens  \nOn every use.", "Rotate refresh tokens on every use.")).toBe(
      "Rotate tokens\nRotate refresh tokens on every use.",
    );
  });

  it("shows each of the title's images once", () => {
    const original = "Match this mockup [Image #1]\nUse the spacing in [Image #2]";
    const rewrite = "Rebuild the header to match the mockup [Image #1], with the spacing shown in [Image #2].";
    expect(keepTitle(original, rewrite)).toBe(
      "Match this mockup [Image #1]\nRebuild the header to match the mockup, with the spacing shown in [Image #2].",
    );
  });

  it("returns the rewrite as it is when there is no title", () => {
    expect(keepTitle("   ", "  Anything  ")).toBe("Anything");
  });
});
