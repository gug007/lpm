import { describe, expect, it } from "vitest";
import { failedLabel, failures, markRetried } from "./failures";
import type { ToolItem } from "./types";

const run = (id: string, subject: string, state: ToolItem["state"]): ToolItem => ({
  id, kind: "tool", what: "run", verb: "Ran", subject, state,
});

describe("failures", () => {
  it("keeps a failure open until the same step passes later", () => {
    const turn = markRetried([run("a", "npm test", "failed"), run("b", "npm run lint", "failed"), run("c", "npm test", "done")]);
    const found = failures(turn as ToolItem[]);
    expect(found.failed.map((call) => call.id)).toEqual(["b"]);
    expect(found.fixed).toBe(1);
    expect(failedLabel(found)).toEqual({ open: "1 failed", fixed: "1 retried" });
    expect(failedLabel(failures([run("a", "npm test", "done")]))).toEqual({});
  });

  it("marks a failure retried once the same step passes, keeping the copy", () => {
    const failed = run("a", "npm test", "failed");
    const passed = run("c", "npm test", "done");
    expect(markRetried([failed])[0]).toBe(failed);
    const first = markRetried([failed, passed])[0];
    expect(first).toMatchObject({ id: "a", state: "failed", retried: true });
    expect(markRetried([failed, passed])[0]).toBe(first);
  });
});
