import { describe, expect, it } from "vitest";
import { nextStepLabel } from "./nextSteps";

describe("nextStepLabel", () => {
  it("says what the step is, without why", () => {
    expect(nextStepLabel("Add tests: nothing covers `refresh()` yet.")).toBe("Add tests");
    expect(nextStepLabel("Run the e2e suite — it touches checkout")).toBe("Run the e2e suite");
    expect(nextStepLabel("Backfill the 212 deliveries (about an hour)")).toBe("Backfill the 212 deliveries");
    expect(nextStepLabel("Drop the column, since nothing reads it")).toBe("Drop the column");
  });

  it("keeps a step that only says what it is, its code without the ticks", () => {
    expect(nextStepLabel("Add the `next_attempt_at` migration.")).toBe("Add the next_attempt_at migration");
    expect(nextStepLabel("Rename auth.ts and re-run it")).toBe("Rename auth.ts and re-run it");
    expect(nextStepLabel("Fix: the flaky test")).toBe("Fix: the flaky test");
  });
});
