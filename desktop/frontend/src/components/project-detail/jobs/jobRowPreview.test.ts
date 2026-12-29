import { describe, expect, it } from "vitest";
import { jobRowAction, jobRowChip, jobRowPreview } from "./jobRowPreview";
import type { JobInfo } from "../../../jobsFormat";

const job = (over: Partial<JobInfo>): JobInfo => ({
  id: "news",
  valid: true,
  enabled: true,
  ...over,
});

describe("jobRowPreview", () => {
  it("previews the newest message, flattened", () => {
    expect(
      jobRowPreview(job({ lastResult: "completed", lastMessage: "## Done\n**Prices** rose" }), ""),
    ).toEqual({ prefix: "", text: "Done Prices rose", tone: "muted" });
  });

  it("puts a question waiting on the user ahead of everything but a broken job", () => {
    const ask = {
      id: "a",
      askedAt: 1,
      status: "open",
      questions: [{ id: "q1", type: "confirm", text: "Deploy to staging?" }],
    };
    expect(jobRowPreview(job({ ask, running: true, unread: 3 }), "Running")).toEqual({
      prefix: "Waiting for your answer · ",
      text: "Deploy to staging?",
      tone: "warning",
    });
    expect(jobRowPreview(job({ ask: { ...ask, status: "answered" }, running: true }), "Running").tone).toBe(
      "running",
    );
  });

  it("counts the questions a job waits on under keys", () => {
    const keyed = (id: string, text: string) => ({
      id,
      askedAt: 1,
      status: "open",
      key: id,
      questions: [{ id: "q1", type: "confirm", text }],
    });
    const asks = [keyed("tg:1", "Reply to Alice?"), keyed("tg:2", "Reply to Bob?")];
    expect(jobRowPreview(job({ ask: asks[0], asks }), "")).toEqual({
      prefix: "2 questions waiting · ",
      text: "Reply to Alice?",
      tone: "warning",
    });
    expect(jobRowChip(job({ asks }))?.label).toBe("2 questions");
  });

  it("counts several unread messages in front of the preview", () => {
    expect(jobRowPreview(job({ unread: 12, lastMessage: "Hello" }), "")).toEqual({
      prefix: "9+ new · ",
      text: "Hello",
      tone: "unread",
    });
    expect(jobRowPreview(job({ unread: 1, lastMessage: "Hello" }), "").prefix).toBe("");
  });

  it("falls back to what the job does before it has said anything", () => {
    expect(jobRowPreview(job({ description: "Check   for updates" }), "").text).toBe(
      "Check for updates",
    );
    expect(jobRowPreview(job({}), "").text).toBe("No runs yet");
  });

  it("lets a state that needs attention win over the last message", () => {
    const said = { lastMessage: "Old answer" };
    expect(jobRowPreview(job({ ...said, valid: false, error: "Bad action" }), "")).toEqual({
      prefix: "",
      text: "Bad action",
      tone: "error",
    });
    expect(jobRowPreview(job({ ...said, running: true }), "Running — 4m").text).toBe(
      "Running — 4m",
    );
    expect(jobRowPreview(job({ ...said, lastResult: "skipped-pending-copy" }), "").tone).toBe(
      "warning",
    );
    expect(jobRowPreview(job({ ...said, lastResult: "error" }), "")).toEqual({
      prefix: "",
      text: "Problem during the run. Open it to see what happened.",
      tone: "error",
    });
  });

  it("names the copy that holds it up, for as long as it does", () => {
    const hold = { project: "web", copy: "web-2", copyName: "web-2" };
    const held = job({ targets: ["web"], lastResult: "skipped-pending-copy", holds: [hold] });
    expect(jobRowPreview(held, "").text).toBe("On hold until you remove web-2, the last run's copy");
    const gone = { ...held, lastMessage: "Bumped 14 packages" };
    expect(jobRowPreview({ ...gone, holds: [] }, "")).toEqual({ prefix: "", text: "Bumped 14 packages", tone: "muted" });
    expect(jobRowPreview({ ...gone, holds: undefined }, "").text).toBe("Skipped — the last run's copy was still there");
  });

  it("counts only the tab's own project there", () => {
    const hold = { project: "web", copy: "web-2", copyName: "web-2" };
    const shared = job({ targets: ["web", "api"], lastMessage: "Bumped 14 packages", holds: [hold] });
    expect(jobRowPreview(shared, "").text).toBe("Bumped 14 packages");
    expect(jobRowPreview(shared, "", "web").text).toContain("web-2");
    expect(jobRowPreview(shared, "", "api").text).toBe("Bumped 14 packages");
  });

  it("says how long a failed run ran and why it failed", () => {
    const failed = job({
      lastResult: "error",
      lastDurationSecs: 192,
      lastNote: "The check couldn't run: `bin/test`: command not found.\n",
      lastMessage: "An older answer",
    });
    expect(jobRowPreview(failed, "")).toEqual({
      prefix: "",
      text: "Problem during the run after 3m 12s · The check couldn't run: bin/test: command not found.",
      tone: "error",
    });
    expect(jobRowPreview(job({ lastResult: "timed-out", lastDurationSecs: 3600 }), "").text).toBe(
      "Stopped — ran too long after 1h. Open it to see what happened.",
    );
  });

  it("starts with the check that failed, then what the run said", () => {
    const checked = { lastResult: "completed", lastVerified: false, unread: 1, lastMessage: "An older answer" };
    expect(
      jobRowPreview(job({ ...checked, lastVerifyCommand: "pnpm  test\n", lastNote: "Updated **zod** to 4.2." }), ""),
    ).toEqual({ prefix: "", text: "pnpm test failed after the run · Updated zod to 4.2.", tone: "error" });
    expect(jobRowPreview(job(checked), "").text).toBe(
      "The check failed after the run. Open it to see what happened.",
    );
    const long = jobRowPreview(job({ ...checked, lastVerifyCommand: "x".repeat(300), lastNote: "Done" }), "").text;
    expect(long).toMatch(/x…x+ failed after the run · Done$/);
    expect(long.length).toBeLessThan(90);
  });

  it("wears the chip and offers the button its standing calls for", () => {
    const worn = (over: Partial<JobInfo>) => [jobRowChip(job(over))?.label, jobRowAction(job(over))];
    const ask = { id: "a", askedAt: 1, status: "open", questions: [] };
    expect(worn({ ask, lastResult: "error" })).toEqual(["Needs you", "answer"]);
    expect(worn({ valid: false, enabled: false })).toEqual(["Can't run", "fix"]);
    expect(worn({ lastResult: "completed", lastVerified: false })).toEqual(["Checks failed", "retry"]);
    expect(worn({ lastResult: "error" })).toEqual(["Failed", "retry"]);
    expect(worn({ lastResult: "completed", lastVerified: true })).toEqual([undefined, null]);
    expect(worn({ lastResult: "error", enabled: false })).toEqual([undefined, null]);
  });
});

describe("one that keeps failing", () => {
  const failing = (runs: string[], over: Partial<JobInfo> = {}) =>
    job({
      lastResult: "error",
      lastDurationSecs: 71,
      lastNote: "pnpm could not sign in",
      runsSince: 1,
      recentRuns: runs.map((result, i) => ({ at: 1000 + i, result })),
      ...over,
    });

  it("says how often, and when it last worked", () => {
    const worked = failing(["completed", "error", "canceled", "error"]);
    expect(jobRowChip(worked)?.label).toBe("Failed 2 times in a row");
    expect(jobRowPreview(worked, "").text).toMatch(/^Last worked Jan 1 \d\d:\d\d · pnpm could not sign in$/);
    expect(jobRowPreview(failing(["error", "error"]), "").text).toBe("Has never worked · pnpm could not sign in");
  });

  it("reads as today after a single failure", () => {
    const once = failing(["completed", "error"]);
    expect(jobRowChip(once)?.label).toBe("Failed");
    expect(jobRowPreview(once, "").text).toBe("Problem during the run after 1m 11s · pnpm could not sign in");
  });

  it("keeps saying which check failed", () => {
    const checks = failing([], {
      lastResult: "completed",
      lastVerified: false,
      lastVerifyCommand: "pnpm test",
      lastNote: "Updated zod",
      recentRuns: [1, 2].map((at) => ({ at: 1000 + at, result: "completed", verified: false })),
    });
    expect(jobRowPreview(checks, "").text).toBe("Has never worked · pnpm test failed after the run · Updated zod");
  });
});

describe("a question with a time limit", () => {
  const ask = {
    id: "a",
    askedAt: 1,
    status: "open",
    expiresAt: 1000 + 40 * 60,
    questions: [{ id: "q1", type: "confirm", text: "Delete 6 unused previews?", yes: "Delete", default: true }],
  };

  it("says what it goes with, and keeps that in sight of a long question", () => {
    const row = jobRowPreview(job({ ask }), "", undefined, 1_000_000);
    expect(row).toMatchObject({ text: "Delete 6 unused previews?", deadline: "Goes with Delete in 40m" });
    const long = { ...ask, questions: [{ ...ask.questions[0], text: "Delete it? ".repeat(40) }] };
    expect(jobRowPreview(job({ ask: long }), "", undefined, 1_000_000).text.length).toBeLessThan(115);
  });
});

describe("a quiet automation", () => {
  const at = Math.floor(Date.now() / 1000);
  it("says how old the last result is once it has looked again", () => {
    const quiet = job({ lastResult: "completed", lastMessage: "Errors doubled", lastRunAt: at - 3 * 86400, quietAt: at - 1200 });
    expect(jobRowPreview(quiet, "")).toMatchObject({ text: "Errors doubled", age: "3d ago" });
    expect(jobRowPreview({ ...quiet, quietAt: at - 4 * 86400 }, "").age).toBeUndefined();
  });
});
