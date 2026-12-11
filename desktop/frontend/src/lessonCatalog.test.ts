import { describe, expect, it } from "vitest";
import { APP_TIPS } from "./components/appTips";
import { CATALOG_LESSONS, LESSON_LEARN_MAX, LESSON_NAME_MAX, catalogLesson, lessonLength } from "./lessonCatalog";
import { LESSONS } from "./lessons";
import { LESSON_TOPICS } from "./lessonTopics";

describe("lesson catalog", () => {
  it("knows every lesson, in the playlist's order", () => {
    expect(CATALOG_LESSONS.map((l) => l.id)).toEqual(LESSONS.map((l) => l.id));
  });

  it("files every lesson under a topic, and leaves no topic empty", () => {
    const topics = new Set(LESSON_TOPICS.map((t) => t.id));
    for (const lesson of CATALOG_LESSONS) expect(topics.has(lesson.topic), lesson.id).toBe(true);
    for (const topic of LESSON_TOPICS) expect(CATALOG_LESSONS.some((l) => l.topic === topic.id), topic.id).toBe(true);
  });

  it("gives each lesson a short name, a length and one line on what it teaches", () => {
    for (const lesson of CATALOG_LESSONS) {
      expect(lesson.name.trim(), lesson.id).not.toBe("");
      expect(lesson.name.length, lesson.name).toBeLessThanOrEqual(LESSON_NAME_MAX);
      expect(lesson.seconds, lesson.id).toBeGreaterThan(0);
      expect(lesson.learn.trim(), lesson.id).not.toBe("");
      expect(lesson.learn.length, lesson.learn).toBeLessThanOrEqual(LESSON_LEARN_MAX);
    }
  });

  it("writes lengths the way YouTube does", () => {
    expect(lessonLength(94)).toBe("1:34");
    expect(lessonLength(60)).toBe("1:00");
    expect(lessonLength(421)).toBe("7:01");
    expect(lessonLength(9)).toBe("0:09");
  });

  it("finds a lesson by its video", () => {
    expect(catalogLesson("052osNYl05U")?.name).toBe("Review code changes");
    expect(catalogLesson("missing")).toBeUndefined();
  });

  it("offers only lessons it has on the footer tips' cards", () => {
    for (const tip of APP_TIPS) if (tip.lesson) expect(catalogLesson(tip.lesson), tip.id).toBeDefined();
  });
});
