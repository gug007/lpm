import { wordStart } from "@/components/search/query-words";
import { LESSON_CHAPTERS, type LessonChapters } from "@/lib/youtube-chapters";
import { LESSON_TOPICS, type LessonCardData, type LessonTopic } from "./lesson-topics";

type Chapters = LessonChapters["chapters"];

// `chapters` are the ones that answer the search, for a lesson whose title and
// line don't already.
export type FoundLesson = LessonCardData & { chapters: Chapters };
export type FoundTopic = Omit<LessonTopic, "lessons"> & { lessons: FoundLesson[] };

const CHAPTERS_SHOWN = 2;

const matcher = (word: string) => new RegExp(wordStart(word), "iu");

function findChapters(chapters: Chapters, words: RegExp[]): Chapters | null {
  if (!words.every((word) => chapters.some(([, name]) => word.test(name)))) return null;
  const hits = chapters.map(([, name]) => words.filter((word) => word.test(name)).length);
  const most = Math.max(...hits);
  return chapters.filter((_, i) => hits[i] === most).slice(0, CHAPTERS_SHOWN);
}

// The lessons with every one of the words in their title, line or chapters, by
// topic. Topics left with none are dropped.
export function findLessons(words: string[]): FoundTopic[] {
  const matchers = words.map(matcher);
  return LESSON_TOPICS.map((topic) => ({
    ...topic,
    lessons: topic.lessons.flatMap((card) => {
      const missing = matchers.filter((word) => !word.test(`${card.title} ${card.line}`));
      if (!missing.length) return [{ ...card, chapters: [] }];
      const chapters = findChapters(LESSON_CHAPTERS[card.lesson].chapters, missing);
      return chapters ? [{ ...card, chapters }] : [];
    }),
  })).filter(({ lessons }) => lessons.length);
}
