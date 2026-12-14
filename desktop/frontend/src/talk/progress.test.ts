import { describe, expect, it } from "vitest";
import { fullTalkPlan } from "./plan";
import { talkUnitError, talkUnitStatus, talkUnits } from "./progress";

const running = { phase: "running" as const, at: { part: 1, step: 1 }, stuck: null, done: false };

describe("how each step of a running plan stands", () => {
  it("is done before where the run has got to, running there and idle after", () => {
    expect(talkUnitStatus(running, 0, 3)).toBe("done");
    expect(talkUnitStatus(running, 1, 0)).toBe("done");
    expect(talkUnitStatus(running, 1, 1)).toBe("running");
    expect(talkUnitStatus(running, 1, 2)).toBe("idle");
    expect(talkUnitStatus(running, 2, 0)).toBe("idle");
  });

  it("shows the step that stopped the run, and every step once it's done", () => {
    const stuck = { ...running, stuck: "no" };
    expect(talkUnitStatus(stuck, 1, 1)).toBe("failed");
    expect(talkUnitError(stuck, 1, 1)).toBe("no");
    expect(talkUnitError(stuck, 1, 0)).toBe("");
    expect(talkUnitError(running, 1, 1)).toBe("");
    expect(talkUnitStatus({ ...running, done: true }, 2, 0)).toBe("done");
    expect(talkUnitStatus({ ...running, phase: "plan" as const, at: null }, 0, 0)).toBe("idle");
  });
});

describe("the units a run goes through", () => {
  it("is each step of a steps part, and one for any other part", () => {
    const step = { do: "start" as const, project: "glimpse", services: [], action: "", label: "" };
    const plan = fullTalkPlan({
      kind: "parts",
      parts: [fullTalkPlan({ kind: "steps", steps: [step, step] }), fullTalkPlan({ kind: "agent", project: "glimpse" })],
    });
    expect(talkUnits(plan)).toEqual([
      { part: 0, step: 0 },
      { part: 0, step: 1 },
      { part: 1, step: 0 },
    ]);
    expect(talkUnits(fullTalkPlan({ kind: "todo", label: "x" }))).toEqual([{ part: 0, step: 0 }]);
  });
});
