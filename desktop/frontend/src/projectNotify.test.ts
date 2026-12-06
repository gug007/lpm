import { describe, expect, it } from "vitest";
import { HOUR, nextMorning } from "./sendLater/time";
import {
  allowsNews,
  effectiveLevel,
  mondayMorning,
  mutePresets,
  nextMuteEnd,
  normalizeProjectNotify,
  notifyMarkText,
  projectPolicy,
  projectSoundLabel,
  isCustomSound,
  soundSetOf,
  withProjectPolicy,
} from "./projectNotify";

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
// A Sunday afternoon, then a Wednesday one.
const SUNDAY = at(2026, 12, 6, 13, 10);
const WEDNESDAY = at(2026, 12, 9, 13, 10);

describe("normalizeProjectNotify", () => {
  it("keeps only known fields and drops what isn't an entry", () => {
    expect(
      normalizeProjectNotify({
        support: { level: "waiting", sound: "lpm:bell", mutedUntil: 5 },
        blog: { level: "loud", sound: "lpm:nope" },
        web: { sound: "Glass" },
        api: { sound: "/Users/me/Sounds/ding.aiff" },
        docs: { sound: "../../bin/sh" },
        "": { level: "off" },
        odd: "off",
      }),
    ).toEqual({
      support: { level: "waiting", sound: "lpm:bell", mutedUntil: 5 },
      blog: {},
      web: { sound: "Glass" },
      api: { sound: "/Users/me/Sounds/ding.aiff" },
      docs: {},
    });
    expect(normalizeProjectNotify(undefined)).toBeUndefined();
    expect(normalizeProjectNotify([])).toBeUndefined();
  });
});

describe("what a project lets through", () => {
  const map = { support: { level: "waiting" as const }, scratch: { level: "off" as const } };

  it("follows the level", () => {
    const support = projectPolicy(map, "support");
    expect(allowsNews(support, true, SUNDAY)).toBe(true);
    expect(allowsNews(support, false, SUNDAY)).toBe(false);
    expect(allowsNews(projectPolicy(map, "scratch"), true, SUNDAY)).toBe(false);
    expect(allowsNews(projectPolicy(map, "web"), false, SUNDAY)).toBe(true);
  });

  it("is silent while muted, then back to its level", () => {
    const policy = { level: "waiting" as const, mutedUntil: SUNDAY + HOUR };
    expect(effectiveLevel(policy, SUNDAY)).toBe("off");
    expect(allowsNews(policy, true, SUNDAY)).toBe(false);
    expect(effectiveLevel(policy, SUNDAY + HOUR)).toBe("waiting");
    expect(notifyMarkText(policy, SUNDAY)).toMatch(/^Muted until /);
    expect(notifyMarkText({}, SUNDAY)).toBeNull();
  });

  it("lets a copy follow its original until it has its own", () => {
    expect(projectPolicy(map, "support-fix", "support")).toEqual({ level: "waiting" });
    expect(projectPolicy({ ...map, "support-fix": { level: "all" } }, "support-fix", "support")).toEqual({
      level: "all",
    });
  });
});

describe("a project's sound", () => {
  it("is one of lpm's sets, or a system sound or file of the user's", () => {
    expect(soundSetOf("lpm:marimba")).toBe("marimba");
    expect(soundSetOf("Glass")).toBeNull();
    expect(isCustomSound("Glass")).toBe(true);
    expect(isCustomSound("lpm:soft")).toBe(false);
    expect(isCustomSound(undefined)).toBe(false);
    expect(projectSoundLabel("lpm:bell")).toBe("Bell");
    expect(projectSoundLabel("Submarine")).toBe("Submarine");
    expect(projectSoundLabel("/Users/me/Sounds/ding.aiff")).toBe("ding.aiff");
  });
});

describe("withProjectPolicy", () => {
  it("drops defaults and ended mutes, and the whole setting once empty", () => {
    const map = { old: { mutedUntil: SUNDAY - 1 }, keep: { level: "off" as const } };
    expect(withProjectPolicy(map, "web", { level: "all" }, SUNDAY)).toEqual({ keep: { level: "off" } });
    expect(withProjectPolicy({ web: { level: "waiting" } }, "web", { level: "all" }, SUNDAY)).toBeUndefined();
    expect(withProjectPolicy(undefined, "web", null, SUNDAY)).toBeUndefined();
  });

  it("keeps a copy's own entry, which is how it stops following", () => {
    const next = withProjectPolicy({ support: { level: "off" } }, "support-fix", {}, SUNDAY, true);
    expect(next).toEqual({ support: { level: "off" }, "support-fix": { level: "all" } });
    expect(withProjectPolicy(next, "support-fix", { sound: "lpm:bell" }, SUNDAY)).toEqual({
      support: { level: "off" },
      "support-fix": { sound: "lpm:bell" },
    });
    expect(withProjectPolicy(next, "support-fix", null, SUNDAY)).toEqual({ support: { level: "off" } });
  });
});

describe("mute times", () => {
  it("offers an hour, five hours and tomorrow morning", () => {
    const presets = mutePresets(WEDNESDAY);
    expect(presets.map((p) => p.key)).toEqual(["1h", "5h", "morning"]);
    expect(presets[2].until).toBe(at(2026, 12, 10, 9));
    expect(presets[2].label).toMatch(/^Until tomorrow, /);
  });

  it("offers Monday morning over the weekend", () => {
    expect(mondayMorning(SUNDAY)).toBeNull();
    expect(mondayMorning(at(2026, 12, 4, 15))).toBe(at(2026, 12, 7, 9));
    expect(mondayMorning(at(2026, 12, 4, 10))).toBeNull();
    expect(mondayMorning(WEDNESDAY)).toBeNull();
    // Sunday's tomorrow morning is Monday already, so it's offered once.
    expect(mutePresets(SUNDAY).map((p) => p.key)).toEqual(["1h", "5h", "morning"]);
    expect(mutePresets(at(2026, 12, 5, 11)).map((p) => p.key)).toEqual(["1h", "5h", "morning", "monday"]);
  });

  it("says this morning when it's still early", () => {
    expect(nextMorning(at(2026, 12, 9, 6))).toBe(at(2026, 12, 9, 9));
    expect(nextMorning(at(2026, 12, 9, 8, 30))).toBe(at(2026, 12, 10, 9));
    expect(mutePresets(at(2026, 12, 9, 6))[2].label).not.toMatch(/tomorrow/);
  });

  it("knows when the next mute lifts", () => {
    const map = { a: { mutedUntil: SUNDAY + 2 * HOUR }, b: { mutedUntil: SUNDAY + HOUR }, c: { mutedUntil: 1 } };
    expect(nextMuteEnd(map, SUNDAY)).toBe(SUNDAY + HOUR);
    expect(nextMuteEnd({}, SUNDAY)).toBeNull();
  });
});
