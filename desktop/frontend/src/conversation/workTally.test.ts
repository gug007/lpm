import { describe, expect, it } from "vitest";
import type { ToolItem } from "./types";
import { tally, workParts } from "./workTally";

const call = (id: string, what: ToolItem["what"], extra: Partial<ToolItem> = {}): ToolItem => ({
  id, kind: "tool", what, verb: "Did", state: "done", ...extra,
});

describe("tally", () => {
  it("counts each kind of step, a subagent apart from what it is", () => {
    const work = tally([
      call("a", "other", { agent: { kind: "Explore" } }),
      call("r1", "read"),
      call("r2", "read"),
      call("s", "search"),
      call("e1", "edit", { path: "a.ts" }),
      call("e2", "edit", { path: "a.ts" }),
      call("e3", "edit", { path: "b.ts" }),
      call("x", "run"),
      call("w", "other"),
      call("k", "think"),
    ]);
    expect(workParts(work).map((part) => part.text)).toEqual([
      "1 agent", "read 2", "searched 1", "edited 2", "ran 1", "1 more",
    ]);
    expect(work.steps).toBe(9);
  });
});
