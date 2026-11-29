import { describe, expect, it } from "vitest";
import { fullTalkPlan } from "./plan";
import {
  clockValue,
  fromLocalDateTime,
  localDateTimeValue,
  talkJobDraft,
  talkWhenChoice,
  talkWhenTakesDate,
  talkWhenText,
  withClock,
  withWhenChoice,
} from "./when";

const now = new Date(2026, 10, 29, 14, 5).getTime();
const tonight = new Date(2026, 10, 29, 22, 0).getTime();
const plan = fullTalkPlan({ project: "saas-app", where: "copy", agent: "codex", prompt: "Update the dependencies" });

describe("when a plan runs", () => {
  it("reads as the row shows it", () => {
    expect(talkWhenText(plan, now)).toBe("Now");
    expect(talkWhenText({ ...plan, when: "done" }, now)).toBe("After its turn");
    expect(talkWhenText({ ...plan, when: "at", at: tonight }, now)).toMatch(/^Today /);
    expect(talkWhenText({ ...plan, when: "at", at: tonight, repeat: "weekdays" }, now)).toMatch(/^Weekdays at /);
    expect(talkWhenText({ ...plan, when: "at", at: tonight, repeat: "weekly" }, now)).toMatch(/^Every Sunday at /);
  });

  it("keeps a picked time and starts a new one on the next hour", () => {
    expect(withWhenChoice(plan, "daily", now)).toEqual({
      when: "at",
      at: new Date(2026, 10, 29, 15, 0).getTime(),
      repeat: "daily",
    });
    expect(withWhenChoice({ ...plan, when: "at", at: tonight }, "once", now)).toEqual({ when: "at", at: tonight, repeat: "" });
    expect(withWhenChoice({ ...plan, when: "at", at: tonight }, "now", now)).toEqual({ when: "now", at: 0, repeat: "" });
    expect(talkWhenChoice({ when: "at", repeat: "weekly" })).toBe("weekly");
  });

  it("edits the date only where it matters", () => {
    expect(talkWhenTakesDate({ when: "at", repeat: "" })).toBe(true);
    expect(talkWhenTakesDate({ when: "at", repeat: "daily" })).toBe(false);
    expect(localDateTimeValue(tonight)).toBe("2026-11-29T22:00");
    expect(fromLocalDateTime("2026-11-29T22:00")).toBe(tonight);
    expect(fromLocalDateTime("")).toBeNull();
    expect(clockValue(tonight)).toBe("22:00");
    expect(withClock(tonight, "07:30")).toBe(new Date(2026, 10, 29, 7, 30).getTime());
  });
});

describe("talkJobDraft", () => {
  it("saves a timed agent as an automation of its project", () => {
    const once = talkJobDraft({ ...plan, label: "deps", when: "at", at: tonight });
    expect(once).toMatchObject({
      label: "deps",
      targets: ["saas-app"],
      time: "22:00",
      dayRule: "once",
      onceDate: "2026-11-29",
      duplicateMode: "copy",
      runMode: "prompt",
      agent: "codex",
    });
    expect(talkJobDraft({ ...plan, when: "at", at: tonight, repeat: "weekdays" })).toMatchObject({
      label: "Update the dependencies",
      dayRule: "week",
      days: ["mon", "tue", "wed", "thu", "fri"],
    });
    expect(talkJobDraft({ ...plan, where: "here", when: "at", at: tonight, repeat: "weekly" })).toMatchObject({
      days: ["sun"],
      duplicateMode: "none",
    });
  });
});
