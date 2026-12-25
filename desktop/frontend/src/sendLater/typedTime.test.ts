import { describe, expect, it } from "vitest";
import { HOUR, MINUTE } from "./time";
import { readTyped } from "./typedTime";

const NOW = new Date(2026, 5, 10, 14, 0, 0).getTime();
const RESET = NOW + 3 * HOUR;

describe("readTyped", () => {
  it("remembers a delay as a delay and a clock time as one", () => {
    expect(readTyped("90m", null, NOW)).toEqual({ at: NOW + 90 * MINUTE, kind: "time", choice: { kind: "delay", ms: 90 * MINUTE } });
    expect(readTyped("5pm", null, NOW)).toMatchObject({ at: NOW + 3 * HOUR, choice: { kind: "clock", minutes: 17 * 60 } });
  });

  it("takes the limit's words only while its reset is on offer", () => {
    expect(readTyped("when limit resets", RESET, NOW)).toEqual({ at: RESET, kind: "limit", choice: null });
    expect(readTyped("reset", null, NOW)).toBeNull();
  });

  it("reads nothing out of a typo", () => {
    expect(readTyped("tomorow 9am", RESET, NOW)).toBeNull();
  });
});
