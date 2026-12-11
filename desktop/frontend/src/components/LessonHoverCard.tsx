import { lessonLength, type FooterLesson } from "../footerLessons";
import { lessonDate } from "../lessons";
import { YoutubeIcon } from "./icons";
import { LessonThumbnail } from "./LessonThumbnail";

export const LESSON_CARD_WIDTH = 340;

// The footer lesson's card: a small frame beside the title, a sentence on what
// it teaches, and where a click goes.
export function LessonHoverCard({ lesson }: { lesson: FooterLesson }) {
  return (
    <span className="flex flex-col gap-2 p-2.5" style={{ width: LESSON_CARD_WIDTH }}>
      <span className="flex items-start gap-2.5">
        <span className="block h-[54px] w-24 shrink-0 overflow-hidden rounded-[5px] bg-[var(--bg-hover)]">
          <LessonThumbnail id={lesson.id} />
        </span>
        <span className="text-[12.5px] font-semibold leading-[17px] text-[var(--text-primary)]">{lesson.title}</span>
      </span>
      <span className="line-clamp-3 text-[12px] leading-[17px] text-[var(--text-secondary)]">{lesson.learn}</span>
      <span className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] [&>svg]:h-3.5 [&>svg]:w-3.5">
        <YoutubeIcon />
        {lessonLength(lesson.seconds)} · {lessonDate(lesson.published)} · Opens on YouTube
      </span>
    </span>
  );
}
