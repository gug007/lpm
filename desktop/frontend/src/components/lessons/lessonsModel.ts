import { span } from "../../keepAwake";
import { CATALOG_LESSONS, type CatalogLesson } from "../../lessonCatalog";
import { LESSON_TOPICS, type LessonTopic, type LessonTopicId } from "../../lessonTopics";
import { queryTokens } from "../../palette/match";
import { daysBetween, localDate } from "../stats/statsDates";

export const LESSONS_TAGLINE = "See how lpm helps you get work done faster";

/** "58 short videos, 2 h 5 min in all". */
export function lessonsSummary(lessons: readonly CatalogLesson[]): string {
  const seconds = lessons.reduce((sum, lesson) => sum + lesson.seconds, 0);
  return `${lessons.length} short videos, ${span(Math.round(seconds / 60))} in all`;
}

export const LESSONS_SUMMARY = lessonsSummary(CATALOG_LESSONS);

const NEW_FOR_DAYS = 7;

// Counted in calendar days, so the viewer's time zone can't move a lesson in
// or out.
export function isNewLesson(published: string, now: Date): boolean {
  const age = daysBetween(published, localDate(now));
  return age >= 0 && age < NEW_FOR_DAYS;
}

/** Every word is somewhere in the lesson's name, title or line. */
export function lessonMatches(lesson: CatalogLesson, words: readonly string[]): boolean {
  if (words.length === 0) return true;
  const text = `${lesson.name} ${lesson.title} ${lesson.learn}`.toLowerCase();
  return words.every((word) => text.includes(word));
}

export type TopicFilter = LessonTopicId | "all";

interface LessonGroup {
  topic: LessonTopic;
  lessons: CatalogLesson[];
}

/** How many lessons outside the picked topic a search finds. */
export function matchesInOtherTopics(lessons: readonly CatalogLesson[], topic: TopicFilter, query: string): number {
  if (topic === "all") return 0;
  const words = queryTokens(query);
  return lessons.filter((l) => l.topic !== topic && lessonMatches(l, words)).length;
}

/** By topic, oldest first: the first lessons of a topic are its basics. */
export function lessonGroups(
  lessons: readonly CatalogLesson[],
  topic: TopicFilter,
  query: string,
): LessonGroup[] {
  const words = queryTokens(query);
  const oldestFirst = [...lessons].reverse();
  return LESSON_TOPICS.filter((t) => topic === "all" || t.id === topic)
    .map((t) => ({
      topic: t,
      lessons: oldestFirst.filter((l) => l.topic === t.id && lessonMatches(l, words)),
    }))
    .filter((group) => group.lessons.length > 0);
}
