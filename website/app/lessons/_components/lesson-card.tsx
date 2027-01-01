"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { formatLength } from "@/components/home/lesson-data";
import { LessonVideoDialog } from "@/components/lesson-video-dialog";
import { YouTubeVideo } from "@/components/youtube-video";
import { lessonPath } from "@/lib/links";
import { LESSON_CHAPTERS } from "@/lib/youtube-chapters";
import type { FoundLesson } from "./find-lessons";
import { FoundChapters } from "./found-chapters";
import { LessonChapters } from "./lesson-chapters";

const SIZES = "(min-width: 1024px) 368px, (min-width: 640px) 50vw, 100vw";
// From here up a card is too small to read the recording in.
const PLAYS_LARGE = "(min-width: 1024px)";

type Play = { start: number; run: number };

export function LessonCard({
  lesson,
  title,
  line,
  chapters,
  words,
}: FoundLesson & { words: string[] }) {
  const [large, setLarge] = useState<{ start: number; open: boolean } | null>(null);
  const [inPlace, setInPlace] = useState<Play | null>(null);
  const cardRef = useRef<HTMLLIElement>(null);
  const pickedRef = useRef<HTMLElement>(null);

  const playLarge = (start: number, button: HTMLElement) => {
    if (!window.matchMedia(PLAYS_LARGE).matches) return false;
    pickedRef.current = button;
    setLarge({ start, open: true });
    return true;
  };

  const playChapter = (start: number, button: HTMLElement) => {
    if (playLarge(start, button)) return;
    setInPlace((last) => ({ start, run: (last?.run ?? 0) + 1 }));
    cardRef.current?.scrollIntoView({ block: "nearest" });
  };

  return (
    <li ref={cardRef} id={lesson} className="flex scroll-mt-12 flex-col">
      <YouTubeVideo
        key={inPlace?.run ?? 0}
        lesson={lesson}
        sizes={SIZES}
        length={formatLength(LESSON_CHAPTERS[lesson].seconds)}
        autoPlay={inPlace !== null}
        start={inPlace?.start}
        onPick={(button) => playLarge(0, button)}
        className="rounded-xl ring-1 ring-black/5 dark:ring-white/10"
      />
      <h3 className="mt-3 text-[17px] leading-snug font-semibold tracking-tight text-gray-900 dark:text-gray-100">
        <Link href={lessonPath(lesson)} className="underline-offset-4 hover:underline">
          {title}
        </Link>
      </h3>
      <p className="mt-1 text-pretty text-sm leading-relaxed text-gray-600 dark:text-gray-400">
        {line}
      </p>
      {chapters.length ? (
        <FoundChapters chapters={chapters} words={words} onPick={playChapter} />
      ) : (
        <LessonChapters lesson={lesson} />
      )}
      {large && (
        <LessonVideoDialog
          lesson={lesson}
          title={title}
          start={large.start}
          open={large.open}
          onClose={() => {
            setLarge({ ...large, open: false });
            pickedRef.current?.focus();
          }}
        >
          <Link
            href={lessonPath(lesson)}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-white underline-offset-4 hover:underline"
          >
            Chapters and transcript
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </LessonVideoDialog>
      )}
    </li>
  );
}
