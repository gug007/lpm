import { basename } from "../../../path";
import type { ReplyMedia } from "../../../conversation/types";
import { MediaCopyButton } from "./MediaCopyButton";
import { MediaName } from "./MediaName";
import { MediaThumb } from "./MediaThumb";
import { MediaUseButton } from "./MediaUseButton";

// One of several pictures a reply made, with its name under it. Hovered or
// reached with Tab, it offers Use in message and Copy image.
export function MediaGridTile({
  media,
  src,
  onOpen,
}: {
  media: ReplyMedia;
  src: string | null;
  onOpen: () => void;
}) {
  return (
    <figure className="group/media relative m-0 flex min-w-0 flex-col gap-1.5">
      <MediaThumb media={media} src={src} onOpen={onOpen} className="aspect-square rounded-[12px]" />
      <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition-opacity group-focus-within/media:opacity-100 group-hover/media:opacity-100">
        <MediaUseButton path={media.path} />
        <MediaCopyButton src={src} />
      </div>
      <figcaption className="text-[11.5px] text-[var(--text-muted)] transition-colors group-hover/media:text-[var(--text-primary)]">
        <MediaName name={basename(media.path)} />
      </figcaption>
    </figure>
  );
}
