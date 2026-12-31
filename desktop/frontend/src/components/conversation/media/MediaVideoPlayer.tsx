import { useEffect, useRef, useState } from "react";
import { Captions, Maximize2, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { captionAt } from "../../../captions";
import { chapterAt } from "../../../gallery/galleryModel";
import type { AnswerVideoLine } from "../../../conversation/answerVideo";
import type { ReplyMedia } from "../../../conversation/types";
import { keepVideoPlace, videoPlace } from "../../../conversation/videoPlace";
import { pauseChatAudio } from "../../../store/chatAudio";
import { useMakingVideosStore } from "../../../store/makingVideos";
import { pickVideoCaptions, useVideoPlayerStore } from "../../../store/videoPlayer";
import { useGallerySrc } from "../../gallery/useGallerySrc";
import { clock, useMediaPreview } from "../../mediaPreview";
import { useCaptions } from "../../useCaptions";
import { MediaSpeedMenu } from "./MediaSpeedMenu";
import type { Back } from "./useMediaViewer";

const CONTROL =
  "flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15";

// The video playing in the reply. Its bar is one segment per chapter, each as
// long as the chapter runs; a click on one seeks to that point. The controls
// step aside while it plays and come back on hover. It goes on from where it was
// left. What it says over it is `lines`, or else its captions file; with the sound
// off that shows even when captions are.
export function MediaVideoPlayer({
  media,
  poster,
  lines,
  from: startAt,
  onOpen,
  onTime,
}: {
  media: ReplyMedia;
  poster: string | null;
  lines?: AnswerVideoLine[];
  /** The second it starts at, when that isn't where it was left. */
  from?: number;
  onOpen: (at: number, back: Back) => void;
  /** Where it has got to, for what's shown beside it. */
  onTime?: (el: HTMLVideoElement) => void;
}) {
  const preview = useMediaPreview(media.path, "video", false, media.version);
  const video = useRef<HTMLVideoElement>(null);
  const [from] = useState(() => startAt ?? videoPlace(media.path));
  const speed = useVideoPlayerStore((s) => s.speed);
  const picked = useVideoPlayerStore((s) => s.captions ?? false);
  const srcOf = useGallerySrc();
  const read = useCaptions(lines?.length ? null : srcOf(media.captions ?? null, media.version));
  const says = lines?.length ? lines : read;
  const [muted, setMuted] = useState(false);
  const [silent, setSilent] = useState(false);
  const captions = says.length > 0 && (picked || silent);
  const [choosing, setChoosing] = useState(false);
  const [time, setTime] = useState(from);
  const [length, setLength] = useState(media.duration ?? 0);
  const [playing, setPlaying] = useState(false);
  const chapters = media.chapters?.length ? media.chapters : [{ at: 0, title: "" }];
  const current = chapterAt(chapters, time);
  const said = captions ? captionAt(says, time) : undefined;

  useEffect(() => {
    if (video.current) video.current.playbackRate = speed;
  }, [speed]);
  const keep = (el: HTMLVideoElement, settled = false) => {
    if (Number.isFinite(el.duration)) keepVideoPlace(media.path, el.currentTime, el.duration, settled);
  };
  const goes = (el: HTMLVideoElement, on: boolean) => {
    setPlaying(on);
    if (on) {
      pauseChatAudio();
      useMakingVideosStore.getState().openFile(media.path);
    } else keep(el, true);
  };
  const toggle = () => {
    const el = video.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => {});
    else el.pause();
  };
  const toggleCaptions = () => {
    setSilent(false);
    pickVideoCaptions(!captions);
  };
  const toggleSound = () => {
    setMuted(!muted);
    setSilent(!muted);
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
        muted={muted}
        playsInline
        preload="metadata"
        onPlay={(e) => goes(e.currentTarget, true)}
        onPause={(e) => goes(e.currentTarget, false)}
        onTimeUpdate={(e) => {
          setTime(e.currentTarget.currentTime);
          keep(e.currentTarget);
          onTime?.(e.currentTarget);
        }}
        onLoadedMetadata={(e) => {
          preview.onLoadedMetadata(e);
          e.currentTarget.playbackRate = speed;
          if (from > 0) e.currentTarget.currentTime = from;
          if (Number.isFinite(e.currentTarget.duration)) setLength(e.currentTarget.duration);
        }}
        onError={preview.onError}
        onClick={toggle}
        className="h-full w-full bg-black object-contain"
      />
      {said && (
        <p
          className={`pointer-events-none absolute inset-x-0 m-0 flex justify-center px-10 transition-[bottom] ${
            playing && !choosing ? "bottom-4 group-focus-within/player:bottom-16 group-hover/player:bottom-16" : "bottom-16"
          }`}
        >
          <span className="text-balance rounded-md bg-black/80 px-2.5 py-1 text-center text-[13px] leading-[18px] text-white">
            {said}
          </span>
        </p>
      )}
      <div
        className={`absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-gradient-to-b from-transparent to-black/60 px-3.5 pb-2.5 pt-12 transition-opacity ${
          playing && !choosing ? "opacity-0 focus-within:opacity-100 group-hover/player:opacity-100" : "opacity-100"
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
        <div className="flex items-center gap-1 text-[12px] text-white">
          <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={toggle} className={CONTROL}>
            {playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
          </button>
          <span className="min-w-0 truncate pl-1 opacity-90">{chapters[current].title}</span>
          <span className="ml-auto shrink-0 pl-2 pr-1.5 tabular-nums opacity-80">
            {clock(Math.floor(time))} / {clock(Math.floor(length))}
          </span>
          <MediaSpeedMenu open={choosing} onOpen={setChoosing} className={CONTROL} />
          {says.length > 0 && (
            <button
              type="button"
              aria-label="Captions"
              aria-pressed={captions}
              title="Captions"
              onClick={toggleCaptions}
              className={`${CONTROL} ${captions ? "" : "opacity-60 hover:opacity-100"}`}
            >
              <Captions size={16} />
            </button>
          )}
          <button
            type="button"
            aria-label={muted ? "Turn sound on" : "Turn sound off"}
            title={muted ? "Turn sound on" : "Turn sound off"}
            onClick={toggleSound}
            className={CONTROL}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button
            type="button"
            aria-label="Full window"
            title="Full window"
            onClick={() => {
              video.current?.pause();
              onOpen(time, seek);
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
