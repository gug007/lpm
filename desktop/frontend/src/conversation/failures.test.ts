import { describe, expect, it } from "vitest";
import { failedLabel, failures } from "./failures";
import type { ToolItem } from "./types";

const run = (id: string, subject: string, state: ToolItem["state"]): ToolItem => ({
  id, kind: "tool", what: "run", verb: "Ran", subject, state,
});

describe("failures", () => {
  it("keeps a failure open until the same step passes later", () => {
    const calls = [run("a", "npm test", "failed"), run("b", "npm run lint", "failed"), run("c", "npm test", "done")];
    const found = failures(calls);
    expect(found.failed.map((call) => call.id)).toEqual(["b"]);
    expect(found.fixed).toBe(1);
    expect(failedLabel(found)).toEqual({ open: "1 failed", fixed: "1 failed, then passed" });
    expect(failedLabel(failures([run("a", "npm test", "done")]))).toEqual({});
  });
});
