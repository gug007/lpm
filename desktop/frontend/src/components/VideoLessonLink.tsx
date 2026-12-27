import { ArrowUpRight } from "lucide-react";
import { BrowserOpenURL } from "../../bridge/runtime";
import { VIDEO_LESSON_LENGTH, VIDEO_LESSON_URL } from "../videoLesson";

// The lesson on YouTube, beside a video card's title: opened in the browser
// without taking focus from the prompt being typed. `short` leaves the room to
// a long title.
export function VideoLessonLink({ short = false }: { short?: boolean }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => BrowserOpenURL(VIDEO_LESSON_URL)}
      aria-label={`Watch the lesson, ${VIDEO_LESSON_LENGTH}`}
      className="-mr-1 flex shrink-0 items-center gap-0.5 rounded-[5px] px-1 text-[11px] font-medium leading-[18px] text-[var(--accent-violet-text)] transition-colors hover:text-[var(--text-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-violet)]/40"
    >
      {short ? "Lesson" : "Watch the lesson"} · {VIDEO_LESSON_LENGTH}
      <ArrowUpRight aria-hidden size={11} strokeWidth={2.2} />
    </button>
  );
}
