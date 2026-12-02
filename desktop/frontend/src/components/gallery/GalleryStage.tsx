import { useEffect, useState, type Ref, type SyntheticEvent } from "react";
import { canPlay } from "../fileMedia";
import type { GalleryItem } from "../../gallery/galleryModel";

interface GalleryStageProps {
  item: GalleryItem;
  src: string | null;
  poster: string | null;
  captions: string | null;
  videoRef: Ref<HTMLVideoElement>;
  onTime: (seconds: number) => void;
  onSize: (w: number, h: number) => void;
}

const FRAME = "rounded-lg shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_25px_50px_-12px_rgba(0,0,0,0.6)]";

// The open image, or the open video playing with its captions.
export function GalleryStage({ item, src, poster, captions, videoRef, onTime, onSize }: GalleryStageProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [item.path]);

  if (failed || !src || (item.kind === "video" && !canPlay(item.path, "video"))) {
    return (
      <p className="text-[13px] text-white/60">
        {!src && !failed ? "Loading…" : "This file can’t be shown here. It may have moved, or its computer is offline."}
      </p>
    );
  }
  if (item.kind === "image") {
    return (
      <img
        key={item.path}
        src={src}
        alt={item.prompt}
        draggable={false}
        onError={() => setFailed(true)}
        onLoad={(e: SyntheticEvent<HTMLImageElement>) => onSize(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
        className={`max-h-full max-w-full object-contain ${FRAME}`}
      />
    );
  }
  return (
    // Opened with a click on Play, so it plays straight away.
    <video
      key={item.path}
      ref={videoRef}
      src={src}
      poster={poster ?? undefined}
      crossOrigin={captions ? "anonymous" : undefined}
      controls
      autoPlay
      playsInline
      preload="metadata"
      onError={() => setFailed(true)}
      onTimeUpdate={(e) => onTime(e.currentTarget.currentTime)}
      onLoadedMetadata={(e) => onSize(e.currentTarget.videoWidth, e.currentTarget.videoHeight)}
      className={`max-h-full max-w-full bg-black ${FRAME}`}
    >
      {captions && <track kind="captions" src={captions} srcLang="en" label="Captions" default />}
    </video>
  );
}
