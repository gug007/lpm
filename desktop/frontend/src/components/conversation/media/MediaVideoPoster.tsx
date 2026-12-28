import { useState } from "react";
import { Play } from "lucide-react";
import { chapterAt } from "../../../gallery/galleryModel";
import type { ReplyMedia } from "../../../conversation/types";
import { videoPlace } from "../../../conversation/videoPlace";
import { clock } from "../../mediaPreview";
import { MediaVideoPeek } from "./MediaVideoPeek";
import { useVideoScrub } from "./useVideoScrub";

// A video before it plays: the still explaincast kept, a Play button, its length.
// Moving across it looks through the video, and one left partway shows where.
export function MediaVideoPoster({
  name,
  media,
  poster,
  onPlay,
}: {
  name: string;
  media: ReplyMedia;
  poster: string | null;
  onPlay: () => void;
}) {
  const length = media.duration ?? 0;
  const [shown, setShown] = useState(false);
  const [left] = useState(() => videoPlace(media.path));
  const { at: peek, over } = useVideoScrub(length);
  const at = peek ?? (left > 0 ? left : null);
  const chapter = peek !== null && media.chapters?.length ? media.chapters[chapterAt(media.chapters, peek)].title : "";
  const remaining = left > 0 && length > left ? `${clock(Math.floor(length - left))} left` : "";
  const tag = peek === null ? remaining || (length > 0 ? clock(Math.floor(length)) : "") : [clock(peek), chapter].filter(Boolean).join(" · ");
  return (
    <button
      type="button"
      aria-label={[`Play ${name}`, remaining].filter(Boolean).join(", ")}
      onClick={onPlay}
      {...over}
      className="group/poster absolute inset-0 flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent-blue)]"
    >
      {poster && (
        <img
          src={poster}
          alt=""
          draggable={false}
          onLoad={() => setShown(true)}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${shown ? "opacity-100" : "opacity-0"}`}
        />
      )}
      {at !== null && <MediaVideoPeek path={media.path} version={media.version} at={at} />}
      <span className="relative flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[rgba(20,20,20,0.82)] text-white transition-transform group-hover/poster:scale-105">
        <Play size={22} fill="currentColor" className="ml-1" />
      </span>
      {tag && (
        <span className="absolute bottom-3.5 right-2.5 max-w-[calc(100%-20px)] truncate rounded-md bg-black/75 px-[7px] py-0.5 text-[11.5px] leading-4 tabular-nums text-white">
          {tag}
        </span>
      )}
      {at !== null && length > 0 && (
        <span aria-hidden style={{ width: `${(at / length) * 100}%` }} className="absolute bottom-0 left-0 h-1 bg-[#a78bfa]" />
      )}
    </button>
  );
}
