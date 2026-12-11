import { describe, expect, it } from "vitest";
import { restartSummary } from "./useUpdateNote";

describe("restartSummary", () => {
  it("says what kept running and what stopped", () => {
    expect(restartSummary({ kept: 3, stopped: 1, ended: 1, actions: 2 })).toBe(
      "3 agents kept running · 1 agent stopped mid-task · 1 terminal ended · 2 actions stopped",
    );
  });

  it("says nothing when nothing was running, or the restart wasn't this lpm's", () => {
    expect(restartSummary({ kept: 0, stopped: 0, ended: 0, actions: 0 })).toBe("");
    expect(restartSummary(undefined)).toBe("");
  });
});
