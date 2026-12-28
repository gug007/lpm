import type { ReplyMedia } from "../../../conversation/types";
import type { SrcOf } from "../../fileMedia";
import { MediaThumb } from "./MediaThumb";

// Several images a reply made, side by side in square tiles, up to four a row.
export function MediaGrid({
  media,
  src,
  onOpen,
}: {
  media: ReplyMedia[];
  src: SrcOf;
  onOpen: (index: number) => void;
}) {
  return (
    <figure className="m-0 flex w-[560px] max-w-full flex-col gap-2">
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(media.length, 4)}, minmax(0, 1fr))` }}>
        {media.map((m, i) => (
          <MediaThumb
            key={m.path}
            media={m}
            src={src(m.path, m.version)}
            onOpen={() => onOpen(i)}
            className="aspect-square rounded-[12px]"
          />
        ))}
      </div>
      <figcaption className="text-[12px] text-[var(--text-muted)]">{media.length} images</figcaption>
    </figure>
  );
}
