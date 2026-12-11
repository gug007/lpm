import type { FooterLesson } from "../footerLessons";
import { lessonLength } from "../lessonCatalog";
import { LessonThumbnail } from "./LessonThumbnail";
import { keepFocus } from "./lessons/cardRow";
import { FooterCard } from "./lessons/FooterCard";
import { FooterLessonRow } from "./lessons/FooterLessonRow";
import { openLesson } from "./lessons/lessonLinks";

// A lesson in the tip's place. It opens on YouTube without taking focus from
// the prompt being typed.
export function AppTipLesson({ lesson }: { lesson: FooterLesson }) {
  return (
    <FooterCard lesson={<FooterLessonRow lesson={lesson} />}>
      <button
        type="button"
        onMouseDown={keepFocus}
        onClick={() => openLesson(lesson.id)}
        className="-ml-1 flex h-6 items-center gap-2 whitespace-nowrap rounded-md px-1 text-[12px] text-[var(--composer-fg-muted)] transition-colors hover:bg-[var(--composer-hover-bg)] hover:text-[var(--composer-fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-violet)]/40"
      >
        <span className="h-[18px] w-8 shrink-0 overflow-hidden rounded-[3px] border border-[var(--composer-border)] bg-[var(--composer-hover-bg)]">
          <LessonThumbnail id={lesson.id} />
        </span>
        <span>{lesson.short}</span>
        <span className="tabular-nums opacity-70">· {lessonLength(lesson.seconds)}</span>
      </button>
    </FooterCard>
  );
}
