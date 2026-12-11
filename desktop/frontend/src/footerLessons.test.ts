import { describe, expect, it } from "vitest";
import { FOOTER_LEFT_OUT, FOOTER_LESSONS, FOOTER_SHORT_MAX } from "./footerLessons";
import { LESSONS } from "./lessons";

describe("footer lessons", () => {
  it("gives every lesson a footer line unless it is left out, in the same order", () => {
    expect(FOOTER_LESSONS.map((l) => l.id)).toEqual(LESSONS.map((l) => l.id).filter((id) => !FOOTER_LEFT_OUT.has(id)));
  });

  it("leaves out only lessons that exist", () => {
    for (const id of FOOTER_LEFT_OUT) expect(LESSONS.some((l) => l.id === id), id).toBe(true);
  });

  it("keeps each line short enough for the footer", () => {
    for (const lesson of FOOTER_LESSONS) {
      expect(lesson.short.trim(), lesson.id).not.toBe("");
      expect(lesson.short.length, lesson.short).toBeLessThanOrEqual(FOOTER_SHORT_MAX);
    }
  });
});
