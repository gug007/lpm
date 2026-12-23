import { describe, expect, it } from "vitest";
import { jobCheckAgent, jobCheckExit, jobCheckFailed, jobCheckPrompt, jobThreadOpens } from "./jobCheck";
import type { JobHistoryEntry } from "./jobsFormat";

const failed = (extra: Partial<JobHistoryEntry> = {}): JobHistoryEntry => ({
  at: 1,
  result: "completed",
  verified: false,
  ...extra,
});

describe("a run's failed check", () => {
  it("opens the run's page even when the run itself said nothing", () => {
    expect(jobThreadOpens({ root: failed(), replies: [] })).toBe(true);
    expect(jobThreadOpens({ root: { at: 1, result: "completed", verified: true }, replies: [] })).toBe(false);
    expect(jobCheckFailed({ at: 1, result: "canceled", verified: false })).toBe(false);
  });

  it("gives an exit code only to a check that exited by itself", () => {
    expect(jobCheckExit(failed({ verifyExitCode: 127 }))).toBe("exit 127");
    expect(jobCheckExit(failed())).toBe("");
  });

  it("tells the agent what ran, how it ended and what it said", () => {
    expect(
      jobCheckPrompt(failed({ verifyCommand: "pnpm test", verifyExitCode: 1, verifyOutput: "FAIL a.test\n" })),
    ).toBe(
      "The check that runs after you finish failed (exit 1).\n\nIt ran:\n```\npnpm test\n```\n\nIt said:\n```\nFAIL a.test\n```\n\nFix what it found, then run it again to make sure it passes.",
    );
  });

  it("reads well for a run an older lpm made", () => {
    expect(jobCheckPrompt(failed())).toBe(
      "The check that runs after you finish failed.\n\nIt printed nothing.\n\nFix what it found, then check your work again.",
    );
  });

  it("names the agent, except a paired computer's own default", () => {
    expect(jobCheckAgent("codex", true)).toBe("Codex");
    expect(jobCheckAgent("", false)).toBe("Claude");
    expect(jobCheckAgent("", true)).toBe("the agent");
  });
});
