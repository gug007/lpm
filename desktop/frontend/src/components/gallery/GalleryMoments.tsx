import { useEffect, useState } from "react";
import { chapterAt } from "../../gallery/galleryModel";
import { clock } from "../mediaPreview";

export interface Moment {
  at: number;
  text: string;
}

// Places in the open video, by time: the one playing is marked, and a click
// plays from another. Follows the video itself, so only a change of place
// redraws anything.
export function GalleryMoments({ moments, video }: { moments: readonly Moment[]; video: HTMLVideoElement | null }) {
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    if (!video) return;
    const follow = () => setCurrent(chapterAt([...moments], video.currentTime));
    follow();
    video.addEventListener("timeupdate", follow);
    return () => video.removeEventListener("timeupdate", follow);
  }, [video, moments]);

  const seek = (seconds: number) => {
    if (!video) return;
    video.currentTime = seconds;
    void video.play().catch(() => {});
  };

  return moments.map((moment, i) => {
    const on = i === current;
    return (
      <button
        key={`${moment.at}-${i}`}
        type="button"
        onClick={() => seek(moment.at)}
        aria-current={on}
        className={`-mx-2 flex gap-2.5 rounded-md px-2 py-1.5 text-left text-[12.5px] leading-[18px] transition-colors ${
          on
            ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
            : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
        }`}
      >
        <span className="w-8 shrink-0 text-[11.5px] tabular-nums text-[var(--text-muted)]">{clock(Math.floor(moment.at))}</span>
        <span className="min-w-0">{moment.text}</span>
      </button>
    );
  });
}
