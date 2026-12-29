import { TriangleAlert } from "lucide-react";
import type { AnswerVideo } from "../../../conversation/answerVideo";
import { failedLabel } from "../../../videoProgress";
import { useGallerySrc } from "../../gallery/useGallerySrc";
import { PILL_BUTTON, useConversationScope } from "../conversationScope";
import { AnswerVideoFrame } from "./AnswerVideoFrame";
import { DismissVideoButton } from "./DismissVideoButton";
import { VideoStill } from "./VideoStill";

// A video that stopped before it was done, over the last there was to see of it:
// where it got to or why, and another go.
export function AnswerVideoFailed({ video, onAgain }: { video: AnswerVideo; onAgain: () => void }) {
  const { resolve } = useConversationScope();
  const src = useGallerySrc();
  const why = failedLabel(video);
  return (
    <AnswerVideoFrame
      caption={
        <span title={why} className="line-clamp-2 min-w-0 flex-1 text-[var(--accent-red-text)]">
          {why}
        </span>
      }
      actions={
        <span className="flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={onAgain} className={`${PILL_BUTTON} h-7 whitespace-nowrap`}>
            Try again
          </button>
          <DismissVideoButton id={video.id} />
        </span>
      }
    >
      <VideoStill still={video.still ? src(resolve(video.still)) : null} />
      <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-white">
        <TriangleAlert size={26} role="img" aria-label="The video didn’t finish" />
      </span>
    </AnswerVideoFrame>
  );
}
