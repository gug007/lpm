import { describe, expect, it } from "vitest";
import { FOOTER_LEARN_MAX, FOOTER_LEFT_OUT, FOOTER_LESSONS, FOOTER_SHORT_MAX, lessonLength } from "./footerLessons";
import { LESSONS } from "./lessons";

describe("footer lessons", () => {
  it("gives every lesson a footer line unless it is left out, in the same order", () => {
    expect(FOOTER_LESSONS.map((l) => l.id)).toEqual(LESSONS.map((l) => l.id).filter((id) => !FOOTER_LEFT_OUT.has(id)));
  });

  it("leaves out only lessons that exist", () => {
    for (const id of FOOTER_LEFT_OUT) expect(LESSONS.some((l) => l.id === id), id).toBe(true);
  });

  it("keeps each line short enough for the footer and its card", () => {
    for (const lesson of FOOTER_LESSONS) {
      expect(lesson.short.trim(), lesson.id).not.toBe("");
      expect(lesson.short.length, lesson.short).toBeLessThanOrEqual(FOOTER_SHORT_MAX);
      expect(lesson.seconds, lesson.id).toBeGreaterThan(0);
      expect(lesson.learn.trim(), lesson.id).not.toBe("");
      expect(lesson.learn.length, lesson.learn).toBeLessThanOrEqual(FOOTER_LEARN_MAX);
    }
  });

  it("writes lengths the way YouTube does", () => {
    expect(lessonLength(94)).toBe("1:34");
    expect(lessonLength(60)).toBe("1:00");
    expect(lessonLength(421)).toBe("7:01");
    expect(lessonLength(9)).toBe("0:09");
  });
});
