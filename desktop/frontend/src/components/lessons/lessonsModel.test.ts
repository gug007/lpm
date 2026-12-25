import { describe, expect, it } from "vitest";
import { CATALOG_LESSONS, type CatalogLesson } from "../../lessonCatalog";
import { LESSON_TOPICS } from "../../lessonTopics";
import { queryTokens } from "../../palette/match";
import { isNewLesson, lessonGroups, lessonMatches, lessonsSummary, matchesInOtherTopics } from "./lessonsModel";

const matches = (l: CatalogLesson, query: string) => lessonMatches(l, queryTokens(query));

const lesson = (over: Partial<CatalogLesson>): CatalogLesson => ({
  id: "x",
  title: "Run Claude Code on a Server",
  published: "2026-12-01",
  topic: "devices",
  name: "Run agents on a remote server",
  seconds: 120,
  learn: "Keep agents working with the laptop shut.",
  ...over,
});

describe("isNewLesson", () => {
  const now = new Date(2026, 11, 11, 23, 30);
  it("counts the last seven calendar days, today included", () => {
    expect(isNewLesson("2026-12-11", now)).toBe(true);
    expect(isNewLesson("2026-12-05", now)).toBe(true);
    expect(isNewLesson("2026-12-04", now)).toBe(false);
  });
  it("leaves out a date still to come", () => {
    expect(isNewLesson("2026-12-12", now)).toBe(false);
  });
});

describe("lessonMatches", () => {
  it("finds every word anywhere in the name, title or line, in any case", () => {
    const l = lesson({});
    expect(matches(l, "")).toBe(true);
    expect(matches(l, "  SERVER  ")).toBe(true);
    expect(matches(l, "laptop claude")).toBe(true);
    expect(matches(l, "laptop phone")).toBe(false);
  });
});

describe("lessonGroups", () => {
  it("puts every lesson under its topic, in the topics' order", () => {
    const groups = lessonGroups(CATALOG_LESSONS, "all", "");
    expect(groups.map((g) => g.topic.id)).toEqual(LESSON_TOPICS.map((t) => t.id));
    expect(groups.reduce((n, g) => n + g.lessons.length, 0)).toBe(CATALOG_LESSONS.length);
  });

  it("starts each topic with its oldest lesson", () => {
    const [older, newer] = [lesson({ id: "a", published: "2026-10-01" }), lesson({ id: "b", published: "2026-11-01" })];
    expect(lessonGroups([newer, older], "all", "")[0].lessons.map((l) => l.id)).toEqual(["a", "b"]);
  });

  it("keeps to one topic, and drops topics a search leaves empty", () => {
    expect(lessonGroups(CATALOG_LESSONS, "automations", "").map((g) => g.topic.id)).toEqual(["automations"]);
    const searched = lessonGroups(CATALOG_LESSONS, "all", "codex statusline");
    expect(searched.length).toBeGreaterThan(0);
    for (const group of searched) for (const l of group.lessons) expect(matches(l, "codex statusline")).toBe(true);
    expect(lessonGroups(CATALOG_LESSONS, "all", "zzzz")).toEqual([]);
  });
});

describe("matchesInOtherTopics", () => {
  const list = [
    lesson({ id: "a", topic: "devices", name: "Limits on a server" }),
    lesson({ id: "b", topic: "accounts", name: "Two limits at once" }),
    lesson({ id: "c", topic: "accounts", name: "Limits, said plainly" }),
  ];

  it("counts what every word finds outside the picked topic", () => {
    expect(matchesInOtherTopics(list, "devices", "limits")).toBe(2);
    expect(matchesInOtherTopics(list, "devices", " limits  ONCE ")).toBe(1);
    expect(matchesInOtherTopics(list, "accounts", "limits")).toBe(1);
    expect(matchesInOtherTopics(list, "accounts", "zzzz")).toBe(0);
  });

  it("has no other topics to count with All picked", () => {
    expect(matchesInOtherTopics(list, "all", "limits")).toBe(0);
  });
});

describe("lessonsSummary", () => {
  it("counts the videos and their running time", () => {
    expect(lessonsSummary([lesson({ seconds: 3000 }), lesson({ seconds: 900 })])).toBe("2 short videos, 1 h 5 min in all");
  });
});
