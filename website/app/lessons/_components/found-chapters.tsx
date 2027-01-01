import { formatLength } from "@/components/home/lesson-data";
import { SearchHighlight } from "@/components/search/search-highlight";
import type { LessonChapters } from "@/lib/youtube-chapters";

export function FoundChapters({
  chapters,
  words,
  onPick,
}: {
  chapters: LessonChapters["chapters"];
  words: string[];
  onPick: (start: number, button: HTMLElement) => void;
}) {
  return (
    <ul className="mt-2 space-y-1.5">
      {chapters.map(([start, name]) => (
        <li key={start}>
          <button
            type="button"
            onClick={(event) => onPick(start, event.currentTarget)}
            className="flex min-h-9 w-full cursor-pointer items-baseline gap-3 rounded-lg bg-gray-100 px-2.5 py-2 text-left text-[13px] text-gray-700 transition-colors hover:bg-gray-200 max-lg:min-h-11 max-lg:items-center dark:bg-white/[0.06] dark:text-gray-300 dark:hover:bg-white/[0.1]"
          >
            <span className="shrink-0 font-mono text-[12px] tabular-nums text-gray-500 dark:text-gray-400">
              <span className="sr-only">Play from </span>
              {formatLength(start)}
            </span>
            <span>
              <SearchHighlight text={name} words={words} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
