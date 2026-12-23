import Image from "next/image";
import { formatLength, OVERVIEW_LESSON } from "@/components/home/lesson-data";
import { youtubeLesson, youtubeWatchUrl } from "@/lib/youtube-lessons";

// A frame of the app itself as the poster: the channel's own thumbnails share
// one title card that shows no app.
export function FooterYouTubeCard() {
  const { id } = youtubeLesson(OVERVIEW_LESSON.lesson);
  return (
    <a
      href={youtubeWatchUrl(id)}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center gap-3.5 rounded-lg focus-visible:outline-offset-4"
    >
      <span className="relative block aspect-video w-26 shrink-0 overflow-hidden rounded-[9px] bg-[#1a1a1a] ring-1 ring-black/10 dark:ring-white/10">
        <Image
          src={OVERVIEW_LESSON.thumbnail}
          alt=""
          fill
          sizes="104px"
          className="object-cover transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.04]"
        />
      </span>
      <span className="text-[13px] leading-snug">
        <span className="block font-semibold text-gray-900 group-hover:underline group-hover:decoration-gray-400 group-hover:underline-offset-4 dark:text-white">
          {OVERVIEW_LESSON.title}
        </span>
        <span className="mt-0.5 block tabular-nums text-gray-500 dark:text-gray-400">
          {formatLength(OVERVIEW_LESSON.seconds)} · YouTube
        </span>
      </span>
    </a>
  );
}
