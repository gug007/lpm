import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ set: vi.fn(), warning: vi.fn(), error: vi.fn() }));
vi.mock("../../bridge/commands", () => ({ KeepAwakeSet: mocks.set }));
vi.mock("../notifications/toast", () => ({ toast: { warning: mocks.warning, error: mocks.error } }));

import type { KeepAwakeState } from "../keepAwake";
import { awakeNeed, heldWords, needWords, stayAwakeUntil } from "./stayAwake";
import { DAY, HOUR, MINUTE } from "./time";

const NOW = new Date(2026, 5, 10, 23, 0, 0).getTime();
const TWO_AM = NOW + 3 * HOUR;

const state = (patch: Partial<KeepAwakeState> = {}): KeepAwakeState => ({
  supported: true,
  screenSupported: true,
  mode: "off",
  active: false,
  agents: 0,
  endsIn: null,
  tailMinutes: 5,
  screen: true,
  battery: true,
  floor: 20,
  power: "idle",
  ...patch,
});
const need = (patch: Partial<KeepAwakeState>, at = TWO_AM, repeats = false, endsAt: number | null = null) =>
  awakeNeed({ state: state(patch), endsAt }, at, repeats, NOW);

describe("awakeNeed", () => {
  it("offers to hold for a prompt half an hour away or more", () => {
    expect(need({})).toBe("hold");
    expect(need({}, NOW + 30 * MINUTE)).toBe("hold");
    expect(need({}, NOW + 29 * MINUTE)).toBeNull();
  });

  it("is quiet once Keep awake covers the time", () => {
    expect(need({ mode: "always", power: "awake" })).toBeNull();
    expect(need({ mode: "timed", power: "awake" }, TWO_AM, false, TWO_AM)).toBeNull();
    expect(need({ mode: "timed", power: "awake" }, TWO_AM, false, TWO_AM - MINUTE)).toBe("hold");
  });

  it("doesn't count on agents still working by then", () => {
    expect(need({ mode: "agents", agents: 2, power: "awake" })).toBe("hold");
  });

  it("says when power stops a Keep awake that would cover it", () => {
    expect(need({ mode: "always", power: "battery", battery: false })).toBe("stopped");
  });

  it("only says it where nothing can hold until then", () => {
    expect(need({ supported: false })).toBe("say");
    expect(need({}, NOW + 6 * DAY)).toBe("say");
  });

  it("says a repeating prompt skips times, however soon the first is", () => {
    expect(need({}, NOW + 5 * MINUTE, true)).toBe("say");
    expect(need({ mode: "timed", power: "awake" }, TWO_AM, true, TWO_AM + HOUR)).toBe("say");
    expect(need({ mode: "always", power: "awake" }, TWO_AM, true)).toBeNull();
  });
});

describe("the words", () => {
  it("name the other computer a prompt goes to", () => {
    expect(needWords(false, null)).toMatch(/^Won't go out if this (Mac|computer) is asleep or lpm is closed$/);
    expect(needWords(false, "Studio")).toContain("Studio must be awake too");
  });

  it("promise nothing past a closed lid or an empty battery", () => {
    expect(heldWords(state(), "none", true)).toMatch(/stays awake until then\. Keep lpm open\.$/);
    expect(heldWords(state(), "sleeps", true)).toContain("Keep lpm and the lid open.");
    expect(heldWords(state({ battery: false }), "sleeps", false)).toContain("and leave it plugged in.");
    expect(heldWords(state(), "sleeps", false)).toContain("On battery it stops at 20%.");
  });
});

describe("stayAwakeUntil", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    mocks.set.mockReset();
    mocks.warning.mockReset();
    return () => vi.useRealTimers();
  });

  it("ends a little after the prompt, on top of what is on", async () => {
    mocks.set.mockResolvedValue(state({ mode: "timed", active: true, power: "awake" }));
    await stayAwakeUntil(TWO_AM);
    expect(mocks.set).toHaveBeenCalledWith("atLeast", 185);
    expect(mocks.warning).not.toHaveBeenCalled();
  });

  it("says so when power won't let it hold", async () => {
    mocks.set.mockResolvedValue(state({ mode: "timed", active: true, power: "battery", battery: false }));
    await stayAwakeUntil(TWO_AM);
    expect(mocks.warning).toHaveBeenCalledWith(
      expect.stringContaining("may sleep before the prompt goes out"),
      expect.objectContaining({ description: expect.stringContaining("On battery") }),
    );
  });
});
