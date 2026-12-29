import { useRef, useState } from "react";
import { Maximize2, Pause, Play } from "lucide-react";
import { chapterAt } from "../../../gallery/galleryModel";
import type { ReplyMedia } from "../../../conversation/types";
import { clock, useMediaPreview } from "../../mediaPreview";

const CONTROL =
  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15";

// The video playing in the reply. Its bar is one segment per chapter, each as
// long as the chapter runs; a click on one seeks to that point. The controls
// step aside while it plays and come back on hover.
export function MediaVideoPlayer({
  media,
  poster,
  from = 0,
  onOpen,
  onTime,
}: {
  media: ReplyMedia;
  poster: string | null;
  /** The second it starts at. */
  from?: number;
  onOpen: (at: number) => void;
  /** Where it has got to, for what's shown beside it. */
  onTime?: (el: HTMLVideoElement) => void;
}) {
  const preview = useMediaPreview(media.path, "video");
  const video = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(from);
  const [length, setLength] = useState(media.duration ?? 0);
  const [playing, setPlaying] = useState(false);
  const chapters = media.chapters?.length ? media.chapters : [{ at: 0, title: "" }];
  const current = chapterAt(chapters, time);

  const toggle = () => {
    const el = video.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => {});
    else el.pause();
  };
  const seek = (seconds: number) => {
    const el = video.current;
    if (!el) return;
    el.currentTime = Math.max(0, seconds);
    setTime(el.currentTime);
  };

  if (preview.error) {
    return (
      <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-[13px] text-white/70">
        {preview.error}
      </p>
    );
  }
  if (!preview.src) {
    return poster ? <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null;
  }
  return (
    <div className="group/player absolute inset-0">
      <video
        ref={video}
        src={preview.src}
        poster={poster ?? undefined}
        autoPlay
        playsInline
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => {
          setTime(e.currentTarget.currentTime);
          onTime?.(e.currentTarget);
        }}
        onLoadedMetadata={(e) => {
          preview.onLoadedMetadata(e);
          if (from > 0) e.currentTarget.currentTime = from;
          if (Number.isFinite(e.currentTarget.duration)) setLength(e.currentTarget.duration);
        }}
        onError={preview.onError}
        onClick={toggle}
        className="h-full w-full bg-black object-contain"
      />
      <div
        className={`absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-gradient-to-b from-transparent to-black/60 px-3.5 pb-2.5 pt-12 transition-opacity ${
          playing ? "opacity-0 focus-within:opacity-100 group-hover/player:opacity-100" : "opacity-100"
        }`}
      >
        <div role="group" aria-label="Chapters" className="flex gap-1">
          {chapters.map((chapter, i) => {
            const end = chapters[i + 1]?.at ?? length;
            const span = Math.max(end - chapter.at, 0.001);
            const fill = Math.min(Math.max((time - chapter.at) / span, 0), 1);
            return (
              <button
                key={`${chapter.at}-${i}`}
                type="button"
                aria-label={chapter.title ? `${chapter.title}, ${clock(chapter.at)}` : "Seek"}
                title={chapter.title || undefined}
                onClick={(e) => {
                  const box = e.currentTarget.getBoundingClientRect();
                  seek(chapter.at + span * ((e.clientX - box.left) / Math.max(box.width, 1)));
                }}
                style={{ flex: `${span} 1 0` }}
                className="group/seg flex h-3.5 min-w-1 items-center"
              >
                <span className="flex h-1 flex-1 overflow-hidden rounded-sm bg-white/30 transition-colors group-hover/seg:bg-white/50">
                  <span className="bg-white" style={{ width: `${fill * 100}%` }} />
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2 text-[12px] text-white">
          <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={toggle} className={CONTROL}>
            {playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
          </button>
          <span className="min-w-0 truncate opacity-90">{chapters[current].title}</span>
          <span className="ml-auto shrink-0 tabular-nums opacity-80">
            {clock(time)} / {clock(length)}
          </span>
          <button
            type="button"
            aria-label="Full window"
            title="Full window"
            onClick={() => {
              video.current?.pause();
              onOpen(time);
            }}
            className={CONTROL}
          >
            <Maximize2 size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
