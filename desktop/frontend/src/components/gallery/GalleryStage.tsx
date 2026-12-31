import { useState, type Ref } from "react";
import type { GalleryItem } from "../../gallery/galleryModel";
import { useVideoPlayerStore } from "../../store/videoPlayer";
import type { MediaPreview } from "../mediaPreview";
import { GalleryPicture } from "./GalleryPicture";
import type { PictureZoom } from "./usePictureZoom";

interface GalleryStageProps {
  item: GalleryItem;
  image: string | null;
  zoom: PictureZoom;
  video: MediaPreview;
  poster: string | null;
  captions: string | null;
  videoRef: Ref<HTMLVideoElement>;
  onImageSize: (w: number, h: number) => void;
}

const FRAME = "rounded-lg shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_25px_50px_-12px_rgba(0,0,0,0.6)]";

const status = (text: string) => <p className="text-[13px] text-white/60">{text}</p>;

// The open image, or the open video playing with its captions. Keyed by the
// file, so nothing carries over from the one before.
export function GalleryStage({ item, image, zoom, video, poster, captions, videoRef, onImageSize }: GalleryStageProps) {
  const [failed, setFailed] = useState(false);
  const [showing] = useState(() => useVideoPlayerStore.getState().captions ?? true);

  if (item.kind === "image") {
    if (failed) return status("This image can’t be shown here. It may have moved, or its computer is offline.");
    if (!image) return status("Loading…");
    return (
      <GalleryPicture
        src={image}
        alt={item.prompt}
        zoom={zoom}
        onError={() => setFailed(true)}
        onSize={onImageSize}
        className={`max-h-full max-w-full object-contain ${FRAME}`}
      />
    );
  }
  if (video.error) return status(video.error);
  if (!video.src) return status("Loading…");
  return (
    // Opened with a click on Play, so it plays straight away.
    <video
      ref={videoRef}
      src={video.src}
      poster={poster ?? undefined}
      crossOrigin={captions ? "anonymous" : undefined}
      controls
      autoPlay
      playsInline
      preload="metadata"
      onError={video.onError}
      onLoadedMetadata={video.onLoadedMetadata}
      className={`max-h-full max-w-full bg-black ${FRAME}`}
    >
      {captions && <track kind="captions" src={captions} srcLang="en" label="Captions" default={showing} />}
    </video>
  );
}
