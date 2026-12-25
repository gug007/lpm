import { describe, expect, it } from "vitest";
import type { KeepAwakeState } from "./keepAwake";
import { keepAwakePausedNote, modeChoiceLabel, modeChoices, setTimeHint } from "./keepAwakeModes";

const state = (patch: Partial<KeepAwakeState>): KeepAwakeState => ({
  supported: true,
  screenSupported: true,
  mode: "agents",
  active: true,
  agents: 2,
  endsIn: null,
  tailMinutes: 5,
  screen: true,
  battery: false,
  floor: 20,
  power: "awake",
  ...patch,
});

describe("modeChoices", () => {
  it("offers a set time only while one runs, and says when it ends", () => {
    const now = new Date(2026, 10, 2, 14, 0).getTime();
    expect(modeChoices("off")).toEqual(["off", "agents", "always"]);
    expect(modeChoices("timed")).toContain("timed");
    expect(modeChoiceLabel("timed", now + 3_600_000, now)).toMatch(/^Until .*(3|15)/);
    expect(modeChoiceLabel("off", null, now)).toBe("Off");
  });
});

describe("keepAwakePausedNote", () => {
  it("says nothing while it holds or is off", () => {
    expect(keepAwakePausedNote(state({}), "this Mac")).toBeNull();
    expect(keepAwakePausedNote(state({ mode: "off", power: "battery" }), "this Mac")).toBeNull();
  });

  it("names the agents at risk", () => {
    expect(keepAwakePausedNote(state({ power: "battery" }), "this Mac")).toBe(
      "On battery, so this Mac can sleep while 2 agents are working.",
    );
    expect(keepAwakePausedNote(state({ power: "battery", agents: 1 }), "Studio")).toBe(
      "On battery, so Studio can sleep while 1 agent is working.",
    );
    expect(keepAwakePausedNote(state({ power: "low", mode: "always", agents: 0 }), "this Mac")).toBe(
      "Battery at 20% or less, so this Mac can sleep.",
    );
    expect(keepAwakePausedNote(state({ power: "failed" }), "this Mac")).toContain("Couldn't keep this Mac awake");
  });
});

describe("setTimeHint", () => {
  it("points at the cup only while it shows", () => {
    expect(setTimeHint({ inSidebar: false, cupShown: true })).toContain("the cup");
    expect(setTimeHint({ inSidebar: false, cupShown: false })).toContain("More › Keep awake");
    expect(setTimeHint({ inSidebar: true, cupShown: true })).not.toContain("More");
  });
});
