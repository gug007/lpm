import { describe, expect, it } from "vitest";
import { copyHoldIn, holdSinceText } from "./jobHolds";
import type { JobInfo } from "./jobsFormat";

const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime();
const NOW = at(25, 12);

describe("an automation held up by its last copy", () => {
  it("says since when, as near as it helps", () => {
    const since = (ms: number) => holdSinceText(ms / 1000, NOW);
    expect(since(at(24, 2))).toBe("On hold since yesterday");
    expect(since(at(25, 2))).toMatch(/^On hold since .*2/);
    const tuesday = new Date(at(22, 2)).toLocaleDateString(undefined, { weekday: "long" });
    expect(since(at(22, 2))).toBe(`On hold since ${tuesday}`);
    expect(since(at(3, 2))).toMatch(/^On hold since .*3/);
    expect(holdSinceText(undefined, NOW)).toBe("On hold");
  });

  it("holds only the project whose copy it is, and nothing that's off", () => {
    const hold = { project: "web", copy: "web-2", copyName: "web-2" };
    const job: JobInfo = { id: "bump", valid: true, enabled: true, holds: [hold] };
    expect(copyHoldIn(job, "web")).toBe(hold);
    expect(copyHoldIn(job, "api")).toBeUndefined();
    expect(copyHoldIn({ ...job, enabled: false }, "web")).toBeUndefined();
  });
});
