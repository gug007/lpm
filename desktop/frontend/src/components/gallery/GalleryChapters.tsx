import { useEffect, useState } from "react";
import type { GalleryChapter } from "../../gallery/galleryModel";
import { formatDuration } from "../mediaPreview";
import { DETAILS_HEADING } from "./galleryStyles";

interface GalleryChaptersProps {
  chapters: GalleryChapter[];
  // The playing video; null until it's on screen.
  video: HTMLVideoElement | null;
}

const chapterAt = (chapters: GalleryChapter[], time: number) =>
  chapters.reduce((at, c, i) => (c.at <= time ? i : at), 0);

// Follows the video itself, so only a change of chapter redraws anything.
export function GalleryChapters({ chapters, video }: GalleryChaptersProps) {
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    if (!video) return;
    const follow = () => setCurrent(chapterAt(chapters, video.currentTime));
    video.addEventListener("timeupdate", follow);
    return () => video.removeEventListener("timeupdate", follow);
  }, [video, chapters]);

  const seek = (seconds: number) => {
    if (!video) return;
    video.currentTime = seconds;
    void video.play().catch(() => {});
  };

  return (
    <section className="flex flex-col gap-0.5">
      <h2 className={`${DETAILS_HEADING} mb-1.5`}>Chapters</h2>
      {chapters.map((c, i) => {
        const on = i === current;
        return (
          <button
            key={`${c.at}-${c.title}`}
            type="button"
            onClick={() => seek(c.at)}
            aria-current={on}
            className={`-mx-2 flex items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[12.5px] transition-colors ${
              on
                ? "bg-[var(--bg-active)] font-medium text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <span className="w-8 shrink-0 text-[11.5px] tabular-nums text-[var(--text-muted)]">
              {formatDuration(c.at) || "0:00"}
            </span>
            <span className="min-w-0">{c.title}</span>
          </button>
        );
      })}
    </section>
  );
}
