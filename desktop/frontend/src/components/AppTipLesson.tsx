import { BrowserOpenURL } from "../../bridge/runtime";
import { lessonLength, type FooterLesson } from "../footerLessons";
import { lessonUrl } from "../lessons";
import { LESSON_CARD_WIDTH, LessonHoverCard } from "./LessonHoverCard";
import { LessonThumbnail } from "./LessonThumbnail";
import { Tooltip } from "./ui/Tooltip";

const HOVER_DELAY_MS = 250;

// A lesson in the tip's place. It opens on YouTube without taking focus from
// the prompt being typed; resting on it shows what it teaches on a card.
export function AppTipLesson({ lesson }: { lesson: FooterLesson }) {
  return (
    <Tooltip
      content={<LessonHoverCard lesson={lesson} />}
      side="top"
      align="start"
      wide
      flush
      maxWidth={LESSON_CARD_WIDTH + 2}
      delay={HOVER_DELAY_MS}
    >
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => BrowserOpenURL(lessonUrl(lesson.id))}
        className="-ml-1 flex h-6 items-center gap-2 whitespace-nowrap rounded-md px-1 text-[12px] text-[var(--composer-fg-muted)] transition-colors hover:bg-[var(--composer-hover-bg)] hover:text-[var(--composer-fg)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-violet)]/40"
      >
        <span className="h-[18px] w-8 shrink-0 overflow-hidden rounded-[3px] border border-[var(--composer-border)] bg-[var(--composer-hover-bg)]">
          <LessonThumbnail id={lesson.id} />
        </span>
        <span>{lesson.short}</span>
        <span className="tabular-nums opacity-70">· {lessonLength(lesson.seconds)}</span>
      </button>
    </Tooltip>
  );
}
