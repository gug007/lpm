import { BrowserOpenURL } from "../../bridge/runtime";
import { LESSONS, lessonDate, lessonUrl } from "../lessons";
import { TUTORIAL_PLAYLIST_URL } from "../sidebarNav";
import { YoutubeIcon } from "./icons";
import { LessonThumbnail } from "./LessonThumbnail";
import { TEXT_ACTION } from "./ui/buttons";

const CARD_LESSONS = LESSONS.slice(0, 3);

export function FeedbackLessonCards() {
  return (
    <>
      <ul aria-label="Lessons" className="mt-2 flex flex-wrap gap-2">
        {CARD_LESSONS.map((lesson) => (
          <li key={lesson.id}>
            <button
              type="button"
              onClick={() => BrowserOpenURL(lessonUrl(lesson.id))}
              title={`${lesson.title} · ${lessonDate(lesson.published)}`}
              className="group flex w-[196px] items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--bg-primary)] p-1.5 text-left transition-colors hover:border-[var(--text-muted)]"
            >
              <span className="h-9 w-16 shrink-0 overflow-hidden rounded-[5px] bg-[var(--bg-hover)]">
                <LessonThumbnail id={lesson.id} />
              </span>
              <span className="line-clamp-2 text-[11.5px] leading-snug text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                {lesson.title}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => BrowserOpenURL(TUTORIAL_PLAYLIST_URL)}
        className={`${TEXT_ACTION} -ml-1.5 mt-1.5`}
      >
        <YoutubeIcon />
        All lessons on YouTube
      </button>
    </>
  );
}
