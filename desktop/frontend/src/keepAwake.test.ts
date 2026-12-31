import { describe, expect, it } from "vitest";
import {
  clock,
  countdownSpan,
  customMinutes,
  keepAwakeBadge,
  keepAwakeCupLabel,
  keepAwakeStatus,
  minutesUntil,
  tailChip,
  tailHint,
  untilAt,
  keepAwakePowerNote,
  readKeepAwake,
  shortLeft,
  span,
  tailChoices,
  tailLabel,
  type KeepAwakeState,
} from "./keepAwake";
import { KEEP_AWAKE_OFF } from "./keepAwake.fixtures";


const with_ = (patch: Partial<KeepAwakeState>): KeepAwakeState => ({ ...KEEP_AWAKE_OFF, ...patch });

describe("readKeepAwake", () => {
  it("reads the backend's state and fills what an older one leaves out", () => {
    expect(readKeepAwake({ mode: "agents", agents: 2, active: true })).toEqual({
      ...KEEP_AWAKE_OFF,
      mode: "agents",
      agents: 2,
      active: true,
      screenSupported: false,
      countWaiting: null,
      canSleep: false,
      canLock: false,
    });
  });

  it("rejects anything that isn't a state", () => {
    expect(readKeepAwake(null)).toBeNull();
    expect(readKeepAwake("off")).toBeNull();
    expect(readKeepAwake({ mode: "forever" })).toBeNull();
  });
});

describe("time words", () => {
  it("counts down in minutes and seconds, then hours", () => {
    expect(clock(272_000)).toBe("4:32");
    expect(clock(1)).toBe("0:01");
    expect(clock(0)).toBe("0:00");
    expect(clock(89 * 60_000 + 58_000)).toBe("1:29:58");
  });

  it("spells lengths and presets", () => {
    expect(span(45)).toBe("45 min");
    expect(span(120)).toBe("2 h");
    expect(span(90)).toBe("1 h 30 min");
    expect(tailLabel(0)).toBe("no extra time");
    expect(tailLabel(5)).toBe("5 min");
  });

  it("reads custom hours and minutes", () => {
    expect(customMinutes("1", "30")).toBe(90);
    expect(customMinutes("", "45")).toBe(45);
    expect(customMinutes("2", "")).toBe(120);
    expect(customMinutes("0", "0")).toBeNull();
    expect(customMinutes("1", "60")).toBeNull();
    expect(customMinutes("100", "0")).toBeNull();
    expect(customMinutes("1.5", "0")).toBeNull();
  });
});

describe("tailChoices", () => {
  it("offers four extra times, plus one set elsewhere", () => {
    expect(tailChoices(5)).toEqual([0, 5, 15, 30]);
    expect(tailChoices(10)).toEqual([0, 5, 10, 15, 30]);
  });
});

describe("shortLeft", () => {
  it("says hours and minutes, then minutes, then the seconds in the last ten minutes", () => {
    expect(shortLeft(101 * 60_000 + 1)).toBe("1h 42m");
    expect(shortLeft(120 * 60_000)).toBe("2h");
    expect(shortLeft(41 * 60_000 + 30_000)).toBe("42m");
    expect(shortLeft(10 * 60_000 + 1)).toBe("11m");
    expect(shortLeft(10 * 60_000)).toBe("10:00");
    expect(shortLeft(272_000)).toBe("4:32");
  });
});

describe("keepAwakeBadge", () => {
  it("says nothing while off", () => {
    expect(keepAwakeBadge(with_({}), null)).toBeNull();
  });

  it("names the agents holding it, then the countdown after them", () => {
    expect(keepAwakeBadge(with_({ mode: "agents", agents: 1, active: true }), null)).toBe("1 agent");
    expect(keepAwakeBadge(with_({ mode: "agents", agents: 3, active: true }), null)).toBe("3 agents");
    expect(keepAwakeBadge(with_({ mode: "agents", active: true }), 299_000)).toBe("4:59");
  });

  it("waits quietly for agents when none work", () => {
    expect(keepAwakeBadge(with_({ mode: "agents" }), null)).toBe("Agents");
  });

  it("counts a set time down and reads On until turned off", () => {
    expect(keepAwakeBadge(with_({ mode: "timed", active: true }), 3_600_000)).toBe("1h");
    expect(keepAwakeBadge(with_({ mode: "timed", active: true }), 101 * 60_000 + 30_000)).toBe("1h 42m");
    expect(keepAwakeBadge(with_({ mode: "always", active: true }), null)).toBe("On");
  });
});

describe("keepAwakePowerNote", () => {
  it("explains why a mode that is on doesn't hold right now", () => {
    expect(keepAwakePowerNote(with_({ mode: "always", power: "battery" }), "this Mac")).toContain("On battery");
    expect(keepAwakePowerNote(with_({ mode: "always", power: "low" }), "this Mac")).toBe(
      "Battery at 20% or less, so this Mac can sleep.",
    );
    expect(keepAwakePowerNote(with_({ mode: "agents", power: "failed" }), "Studio")).toContain("Couldn't keep Studio awake");
    expect(keepAwakePowerNote(with_({ mode: "always", power: "awake" }), "this Mac")).toBeNull();
  });

  it("stays quiet while off", () => {
    expect(keepAwakePowerNote(with_({ power: "battery" }), "this Mac")).toBeNull();
  });
});

describe("countdownSpan", () => {
  const MIN = 60_000;

  it("measures a new countdown from when it is first seen", () => {
    expect(countdownSpan(null, 1_000 + 30 * MIN, 1_000)).toEqual({ endsAt: 1_000 + 30 * MIN, ms: 30 * MIN });
    expect(countdownSpan(null, null, 1_000)).toBeNull();
  });

  it("keeps the span while events re-derive the same end", () => {
    const span = countdownSpan(null, 30 * MIN, 0);
    expect(countdownSpan(span, 30 * MIN + 400, 10 * MIN)).toBe(span);
    expect(countdownSpan(span, 30 * MIN - 400, 10 * MIN)).toBe(span);
  });

  it("starts over when the end moves, as +1 h or a new time does", () => {
    const span = countdownSpan(null, 30 * MIN, 0);
    expect(countdownSpan(span, 90 * MIN, 20 * MIN)).toEqual({ endsAt: 90 * MIN, ms: 70 * MIN });
    expect(countdownSpan(span, 25 * MIN, 20 * MIN)).toEqual({ endsAt: 25 * MIN, ms: 5 * MIN });
  });
});

describe("keepAwakeCupLabel", () => {
  it("says why the machine is awake and for how long", () => {
    expect(keepAwakeCupLabel(with_({ mode: "agents", active: true, agents: 1 }), null)).toBe("1 agent working");
    expect(keepAwakeCupLabel(with_({ mode: "agents", active: true }), 4 * 60_000 + 1)).toBe("5 min left");
    expect(keepAwakeCupLabel(with_({ mode: "timed", active: true }), 90 * 60_000)).toBe("1 h 30 min left");
    expect(keepAwakeCupLabel(with_({ mode: "timed", active: true }), 0)).toBe("1 min left");
    expect(keepAwakeCupLabel(with_({ mode: "always", active: true }), null)).toBe("until you turn it off");
  });

  it("says when it waits for an agent, and why it isn't held", () => {
    expect(keepAwakeCupLabel(with_({ mode: "agents" }), null)).toBe("ready for the next agent");
    expect(keepAwakeCupLabel(with_({ mode: "always", power: "battery" }), null)).toBe("on battery, so not held");
    expect(keepAwakeCupLabel(with_({ mode: "agents", power: "low", floor: 30 }), null)).toBe(
      "battery at 30% or less, so not held",
    );
    expect(keepAwakeCupLabel(with_({ mode: "timed", power: "failed" }), 60_000)).toBe("couldn't keep it awake");
  });
});

describe("the after-agents chips", () => {
  it("say None for no extra time, and what each does", () => {
    expect(tailChip(0)).toBe("None");
    expect(tailChip(15)).toBe("15m");
    expect(tailHint(0)).toBe("Can sleep as soon as the last agent finishes");
    expect(tailHint(30)).toBe("Stays awake 30 min after the last agent finishes");
  });
});

describe("until a time of day", () => {
  const now = new Date(2026, 10, 21, 9, 52, 30);

  it("is today while the time is ahead, else tomorrow", () => {
    const today = untilAt("18", "00", now)!;
    expect(new Date(today)).toEqual(new Date(2026, 10, 21, 18, 0, 0));
    expect(minutesUntil(today, now)).toBe(488);
    const tomorrow = untilAt("9", "30", now)!;
    expect(new Date(tomorrow)).toEqual(new Date(2026, 10, 22, 9, 30, 0));
    expect(new Date(untilAt("9", "52", new Date(2026, 10, 21, 9, 52, 0))!).getDate()).toBe(22);
    expect(untilAt("7", "", now)).toEqual(new Date(2026, 10, 22, 7, 0, 0).getTime());
  });

  it("rejects what isn't a clock time", () => {
    for (const [h, m] of [["", "00"], ["24", "00"], ["18", "60"], ["x", "00"], ["1.5", "00"], ["-1", "00"]]) {
      expect(untilAt(h, m, now)).toBeNull();
    }
  });

  it("needs at least a minute", () => {
    expect(minutesUntil(now.getTime() + 1_000, now)).toBe(1);
  });
});

describe("the menu's status", () => {
  it("is Off, Waiting, Awake or Paused", () => {
    expect(keepAwakeStatus(with_({}))).toBe("off");
    expect(keepAwakeStatus(with_({ mode: "agents" }))).toBe("waiting");
    expect(keepAwakeStatus(with_({ mode: "agents", active: true, agents: 1 }))).toBe("awake");
    expect(keepAwakeStatus(with_({ mode: "always", power: "battery" }))).toBe("paused");
  });
});
