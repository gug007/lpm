import { ChevronDown } from "lucide-react";
import { formatLength } from "@/components/home/lesson-data";
import { LESSON_CHAPTERS } from "@/lib/youtube-chapters";
import { youtubeLesson, youtubeWatchUrl, type YouTubeLessonId } from "@/lib/youtube-lessons";
import { LessonWatchedMark } from "./lesson-watched-mark";

export function LessonChapters({ lesson }: { lesson: YouTubeLessonId }) {
  const { chapters } = LESSON_CHAPTERS[lesson];
  const url = youtubeWatchUrl(youtubeLesson(lesson).id);
  return (
    <details className="group mt-1 text-[13px]">
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1 font-medium text-gray-600 transition-colors hover:text-gray-900 dark:text-gray-300 dark:hover:text-white [&::-webkit-details-marker]:hidden">
        {chapters.length} chapters
        <ChevronDown
          className="h-3.5 w-3.5 transition-transform duration-200 group-open:rotate-180"
          aria-hidden
        />
        <LessonWatchedMark lesson={lesson} />
      </summary>
      <ol className="mt-1 space-y-0.5">
        {chapters.map(([start, name]) => (
          <li key={start}>
            <a
              href={`${url}&t=${start}s`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex gap-3 rounded-md py-1 text-gray-600 transition-colors hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
            >
              <span className="w-9 shrink-0 font-mono text-[12px] tabular-nums text-gray-400 dark:text-gray-500">
                {formatLength(start)}
              </span>
              {name}
            </a>
          </li>
        ))}
      </ol>
    </details>
  );
}
