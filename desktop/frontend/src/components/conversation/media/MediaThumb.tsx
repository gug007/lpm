import type { CSSProperties } from "react";
import { basename } from "../../../path";
import type { ReplyMedia } from "../../../conversation/types";
import { MediaPicture } from "./MediaPicture";

// A picture's tile in a row of them; a click opens it whole.
export function MediaThumb({
  media,
  src,
  onOpen,
  className,
  style,
}: {
  media: ReplyMedia;
  src: string | null;
  onOpen: () => void;
  className: string;
  style?: CSSProperties;
}) {
  const name = basename(media.path);
  return (
    <button
      type="button"
      aria-label={`${name}, full window`}
      title={name}
      onClick={onOpen}
      style={style}
      className={`relative cursor-zoom-in overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] ${className}`}
    >
      <MediaPicture key={src} src={src} small />
    </button>
  );
}
