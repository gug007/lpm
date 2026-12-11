import { lessonLength, type CatalogLesson } from "../../lessonCatalog";
import { lessonDate } from "../../lessons";
import { YoutubeIcon } from "../icons";
import { LessonThumbnail } from "../LessonThumbnail";
import { CARD_ROW, keepFocus } from "./cardRow";
import { openLesson } from "./lessonLinks";

export function FooterLessonRow({ lesson }: { lesson: CatalogLesson }) {
  return (
    <button
      type="button"
      onMouseDown={keepFocus}
      onClick={() => openLesson(lesson.id)}
      className={`flex flex-col gap-2 p-1 ${CARD_ROW}`}
    >
      <span className="flex items-start gap-2.5">
        <span className="block h-[54px] w-24 shrink-0 overflow-hidden rounded-[5px] bg-[var(--bg-hover)]">
          <LessonThumbnail id={lesson.id} />
        </span>
        <span className="text-[12.5px] font-semibold leading-[17px] text-[var(--text-primary)]">{lesson.title}</span>
      </span>
      <span className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] [&>svg]:h-3.5 [&>svg]:w-3.5">
        <YoutubeIcon />
        {lessonLength(lesson.seconds)} · {lessonDate(lesson.published)} · Opens on YouTube
      </span>
    </button>
  );
}
