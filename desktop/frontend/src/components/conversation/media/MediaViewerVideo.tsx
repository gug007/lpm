import { useState } from "react";
import type { ReplyMedia } from "../../../conversation/types";
import { keepVideoPlace, videoPlace } from "../../../conversation/videoPlace";
import { useMakingVideosStore } from "../../../store/makingVideos";
import { useVideoPlayerStore } from "../../../store/videoPlayer";
import { useGallerySrc } from "../../gallery/useGallerySrc";
import { useMediaPreview } from "../../mediaPreview";
import { useVideoHabits } from "../../useVideoHabits";

const STATUS = "text-[13px] text-white/60";

// The open video, playing from where the reply left it, or else from where it
// was left last. It keeps its place as the reply's player does.
export function MediaViewerVideo({
  media: { path, version, captions },
  startAt,
  onTime,
}: {
  media: ReplyMedia;
  startAt?: number;
  onTime: (seconds: number) => void;
}) {
  const video = useMediaPreview(path, "video", false, version);
  const [from] = useState(() => startAt ?? videoPlace(path));
  const [showing] = useState(() => useVideoPlayerStore.getState().captions ?? false);
  const [element, setElement] = useState<HTMLVideoElement | null>(null);
  const words = useGallerySrc()(captions ?? null, version);
  useVideoHabits(element);
  const keep = (el: HTMLVideoElement, settled = false) => {
    onTime(el.currentTime);
    if (Number.isFinite(el.duration)) keepVideoPlace(path, el.currentTime, el.duration, settled);
  };
  if (video.error) return <p className={STATUS}>{video.error}</p>;
  if (!video.src) return <p className={STATUS}>Loading…</p>;
  return (
    <video
      ref={setElement}
      src={video.src}
      crossOrigin={words ? "anonymous" : undefined}
      controls
      autoPlay
      playsInline
      preload="metadata"
      onPlay={() => useMakingVideosStore.getState().openFile(path)}
      onError={video.onError}
      onTimeUpdate={(e) => keep(e.currentTarget)}
      onPause={(e) => keep(e.currentTarget, true)}
      onLoadedMetadata={(e) => {
        video.onLoadedMetadata(e);
        if (from > 0) e.currentTarget.currentTime = from;
      }}
      className="max-h-full max-w-full rounded-[10px] bg-black"
    >
      {words && <track kind="captions" src={words} srcLang="en" label="Captions" default={showing} />}
    </video>
  );
}
