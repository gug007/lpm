import { lessonLength, type CatalogLesson } from "../../lessonCatalog";
import { LessonThumbnail } from "../LessonThumbnail";
import { openLesson } from "./lessonLinks";

export function LessonCard({ lesson, isNew }: { lesson: CatalogLesson; isNew: boolean }) {
  return (
    <button
      type="button"
      onClick={() => openLesson(lesson.id)}
      title={lesson.title}
      className="group flex min-w-0 flex-col gap-2 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-violet)]/40 focus-visible:ring-offset-4 focus-visible:ring-offset-[var(--bg-primary)]"
    >
      <span className="relative block aspect-video w-full overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-hover)] transition-opacity group-hover:opacity-90">
        <LessonThumbnail id={lesson.id} />
        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1 text-[10.5px] font-semibold leading-4 tabular-nums text-white">
          {lessonLength(lesson.seconds)}
        </span>
      </span>
      <span className="flex items-start gap-1.5">
        <span className="min-w-0 flex-1 text-[13px] font-semibold leading-[18px] text-[var(--text-primary)]">
          {lesson.name}
        </span>
        {isNew && (
          <span className="mt-px shrink-0 rounded bg-[var(--accent-violet)]/15 px-1.5 text-[10px] font-semibold leading-4 text-[var(--accent-violet)]">
            New
          </span>
        )}
      </span>
      <span className="line-clamp-2 text-[12px] leading-[17px] text-[var(--text-muted)]">{lesson.learn}</span>
    </button>
  );
}
