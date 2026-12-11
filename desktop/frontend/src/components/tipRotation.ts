import type { FooterLesson } from "../footerLessons";
import type { AppTip } from "./appTips";

export type FooterItem = { kind: "tip"; tip: AppTip } | { kind: "lesson"; lesson: FooterLesson };

// Every third item is a lesson; tips and lessons each go round on their own.
const LESSON_EVERY = 3;

export function footerItemAt(
  index: number,
  tips: readonly AppTip[],
  lessons: readonly FooterLesson[],
): FooterItem | null {
  if (tips.length === 0) {
    return lessons.length > 0 ? { kind: "lesson", lesson: lessons[index % lessons.length] } : null;
  }
  if (lessons.length === 0) return { kind: "tip", tip: tips[index % tips.length] };
  const lessonsBefore = Math.floor(index / LESSON_EVERY);
  if (index % LESSON_EVERY === LESSON_EVERY - 1) {
    return { kind: "lesson", lesson: lessons[lessonsBefore % lessons.length] };
  }
  return { kind: "tip", tip: tips[(index - lessonsBefore) % tips.length] };
}
