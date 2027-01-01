import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { formatLength } from "@/components/home/lesson-data";
import { lessonPath } from "@/lib/links";
import { LESSON_CHAPTERS } from "@/lib/youtube-chapters";
import { youtubeLesson, youtubeThumbnailUrl } from "@/lib/youtube-lessons";
import type { FiledLesson } from "../../_components/lesson-topics";

export function NextLesson({ lesson, title, topic }: FiledLesson) {
  const length = formatLength(LESSON_CHAPTERS[lesson].seconds);
  return (
    <Link
      href={lessonPath(lesson)}
      className="mt-4 flex items-center gap-4 rounded-2xl border border-gray-200 p-2.5 pr-4 transition-colors hover:border-gray-300 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900 sm:pr-5 dark:border-gray-800 dark:hover:border-gray-700 dark:hover:bg-white/[0.03] dark:focus-visible:outline-white"
    >
      <span className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-[#ebe5d9]">
        <Image
          src={youtubeThumbnailUrl(youtubeLesson(lesson).id)}
          alt=""
          fill
          sizes="112px"
          className="object-cover"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] leading-snug text-gray-500 dark:text-gray-400">
          Next in {topic.title}{" "}
        </span>
        <span className="mt-0.5 block text-pretty text-base leading-snug font-semibold tracking-tight text-gray-900 dark:text-gray-100">
          {title}{" "}
        </span>
        <span className="mt-0.5 block font-mono text-[12px] tabular-nums text-gray-500 sm:hidden dark:text-gray-400">
          {length}
        </span>
      </span>
      <span className="font-mono text-[13px] tabular-nums text-gray-500 max-sm:hidden dark:text-gray-400">
        {length}
      </span>
      <ArrowRight className="h-[18px] w-[18px] shrink-0 text-gray-700 dark:text-gray-300" aria-hidden />
    </Link>
  );
}
