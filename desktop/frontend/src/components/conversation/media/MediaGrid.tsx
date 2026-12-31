import type { ReplyMedia } from "../../../conversation/types";
import type { SrcOf } from "../../fileMedia";
import { MediaGridTile } from "./MediaGridTile";

// Several images a reply made, side by side in square tiles, up to four a row,
// each named under it.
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
    <div
      className="grid w-[560px] max-w-full gap-x-2 gap-y-3"
      style={{ gridTemplateColumns: `repeat(${Math.min(media.length, 4)}, minmax(0, 1fr))` }}
    >
      {media.map((m, i) => (
        <MediaGridTile key={m.path} media={m} src={src(m.path, m.version)} onOpen={() => onOpen(i)} />
      ))}
    </div>
  );
}
