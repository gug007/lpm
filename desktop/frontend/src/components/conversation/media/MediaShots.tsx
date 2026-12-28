import { aspectOf } from "../../../conversation/replyMedia";
import type { ReplyMedia } from "../../../conversation/types";
import type { SrcOf } from "../../fileMedia";
import { MediaThumb } from "./MediaThumb";

const HEIGHT = 160;

// Pictures the reply names (a screenshot the agent took), small under its
// words, each in its own shape; a click opens it whole.
export function MediaShots({
  media,
  src,
  onOpen,
}: {
  media: ReplyMedia[];
  src: SrcOf;
  onOpen: (index: number) => void;
}) {
  return (
    <div className="mt-3.5 flex flex-wrap gap-2.5">
      {media.map((m, i) => (
        <MediaThumb
          key={m.path}
          media={m}
          src={src(m.path, m.version)}
          onOpen={() => onOpen(i)}
          style={{ width: Math.round(Math.min(Math.max(HEIGHT * aspectOf(m, 3 / 4), 90), 300)), height: HEIGHT }}
          className="max-w-full rounded-[10px] shadow-[0_0_0_1px_var(--border)]"
        />
      ))}
    </div>
  );
}
