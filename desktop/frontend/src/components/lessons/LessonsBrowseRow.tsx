import { ChevronRight } from "lucide-react";
import { CARD_ROW, keepFocus } from "./cardRow";
import { openLessonsView } from "./lessonLinks";
import { LESSONS_SUMMARY, LESSONS_TAGLINE } from "./lessonsModel";

export function LessonsBrowseRow() {
  return (
    <button
      type="button"
      onMouseDown={keepFocus}
      onClick={openLessonsView}
      className={`flex items-center gap-2.5 bg-[var(--bg-hover)]/50 py-2 pl-2.5 pr-2 ${CARD_ROW}`}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[12.5px] font-semibold leading-[17px] text-[var(--text-primary)]">{LESSONS_TAGLINE}</span>
        <span className="text-[11px] leading-[15px] text-[var(--text-muted)]">{LESSONS_SUMMARY}</span>
      </span>
      <ChevronRight size={16} className="shrink-0 text-[var(--text-secondary)]" aria-hidden />
    </button>
  );
}
