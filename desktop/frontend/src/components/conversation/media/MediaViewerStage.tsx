import { useState } from "react";
import type { ReplyMedia } from "../../../conversation/types";
import { MediaViewerVideo } from "./MediaViewerVideo";

const STATUS = "text-[13px] text-white/60";

// The open picture, or the open video. Keyed by the file, so nothing carries
// over from the one before.
export function MediaViewerStage({
  media,
  src,
  startAt,
  onTime,
}: {
  media: ReplyMedia;
  src: string | null;
  startAt?: number;
  onTime: (seconds: number) => void;
}) {
  const [gone, setGone] = useState(false);
  if (media.kind === "video") return <MediaViewerVideo media={media} startAt={startAt} onTime={onTime} />;
  if (gone) return <p className={STATUS}>Moved or deleted</p>;
  if (!src) return <p className={STATUS}>Loading…</p>;
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      onError={() => setGone(true)}
      className="max-h-full max-w-full rounded-[10px] object-contain"
    />
  );
}
