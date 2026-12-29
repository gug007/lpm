import { useState } from "react";
import { basename } from "../../../path";
import type { ReplyMedia } from "../../../conversation/types";
import { wasPlayingAt } from "../../../conversation/videoHandover";
import { formatDuration } from "../../mediaPreview";
import { MediaVideoPlayer } from "./MediaVideoPlayer";
import { MediaVideoPoster } from "./MediaVideoPoster";

// A video the reply made: its still and length until Play, then it plays in
// place, its bar cut into its chapters.
export function MediaVideo({
  media,
  src,
  onOpen,
}: {
  media: ReplyMedia;
  src: (path: string) => string | null;
  onOpen: (at: number) => void;
}) {
  const [from] = useState(() => wasPlayingAt(media.path));
  const [started, setStarted] = useState(from !== null);
  const name = basename(media.path);
  const poster = media.poster ? src(media.poster) : null;
  return (
    <figure className="m-0 flex w-[640px] max-w-full flex-col gap-2">
      <div className="relative aspect-video overflow-hidden rounded-[14px] bg-black">
        {started ? (
          <MediaVideoPlayer media={media} poster={poster} from={from ?? 0} onOpen={onOpen} />
        ) : (
          <MediaVideoPoster
            name={name}
            poster={poster}
            length={formatDuration(media.duration ?? 0)}
            onPlay={() => setStarted(true)}
          />
        )}
      </div>
      <figcaption className="truncate text-[12px] text-[var(--text-muted)]" title={media.path}>
        {name}
      </figcaption>
    </figure>
  );
}
