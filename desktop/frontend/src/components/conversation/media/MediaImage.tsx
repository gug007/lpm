import { Check, Copy, Maximize2, X } from "lucide-react";
import { useConfirmFlashFor } from "../../../hooks/useConfirmFlash";
import { basename } from "../../../path";
import { aspectOf } from "../../../conversation/replyMedia";
import type { ReplyMedia } from "../../../conversation/types";
import { copyImage } from "./copyImage";
import { MediaOverlayButton } from "./MediaOverlayButton";
import { MediaPicture } from "./MediaPicture";

// The image a reply is about, at the width of a column and in its own shape,
// named under it. Hovered, it offers Copy and Full window; a click opens it whole.
export function MediaImage({ media, src, onOpen }: { media: ReplyMedia; src: string | null; onOpen: () => void }) {
  const [copied, flash] = useConfirmFlashFor<boolean>();
  const name = basename(media.path);
  const copy = () => {
    if (!src) return;
    copyImage(src).then(
      () => flash(true),
      () => flash(false, 2500),
    );
  };
  return (
    <figure className="m-0 flex w-[560px] max-w-full flex-col gap-2">
      <div
        role="button"
        tabIndex={0}
        aria-label={`${name}, full window`}
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpen();
          }
        }}
        style={{ aspectRatio: aspectOf(media, 3 / 2) }}
        className="group/media relative max-h-[560px] cursor-zoom-in overflow-hidden rounded-[14px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
      >
        <MediaPicture key={src} src={src} />
        <div className="absolute right-2.5 top-2.5 flex gap-1.5 opacity-0 transition-opacity group-hover/media:opacity-100 group-focus-within/media:opacity-100">
          <MediaOverlayButton
            label={copied === null ? "Copy image" : copied ? "Copied" : "Couldn't copy"}
            icon={copied === null ? Copy : copied ? Check : X}
            onClick={copy}
          />
          <MediaOverlayButton label="Full window" icon={Maximize2} onClick={onOpen} />
        </div>
      </div>
      <figcaption className="truncate text-[12px] text-[var(--text-muted)]" title={media.path}>
        {name}
      </figcaption>
    </figure>
  );
}
