import { lessonLength, type CatalogLesson } from "../../lessonCatalog";
import { YoutubeIcon } from "../icons";
import { LessonThumbnail } from "../LessonThumbnail";
import { CARD_ROW, keepFocus } from "./cardRow";
import { openLesson } from "./lessonLinks";

export function TipLessonRow({ lesson }: { lesson: CatalogLesson }) {
  return (
    <>
      <span className="px-1 pt-0.5 text-[11px] font-semibold text-[var(--text-muted)]">Watch how</span>
      <button
        type="button"
        onMouseDown={keepFocus}
        onClick={() => openLesson(lesson.id)}
        title={lesson.title}
        className={`flex items-center gap-2.5 p-1 ${CARD_ROW}`}
      >
        <span className="block h-9 w-16 shrink-0 overflow-hidden rounded bg-[var(--bg-hover)]">
          <LessonThumbnail id={lesson.id} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[12.5px] font-semibold leading-[17px] text-[var(--text-primary)]">{lesson.name}</span>
          <span className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] [&>svg]:h-3.5 [&>svg]:w-3.5">
            <YoutubeIcon />
            {lessonLength(lesson.seconds)} · Opens on YouTube
          </span>
        </span>
      </button>
    </>
  );
}
