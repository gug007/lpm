import { TriangleAlert, X } from "lucide-react";
import { failedLabel, type AnswerVideo } from "../../../conversation/answerVideo";
import { useGallerySrc } from "../../gallery/useGallerySrc";
import { PILL_BUTTON, useConversationScope } from "../conversationScope";
import { AnswerVideoFrame } from "./AnswerVideoFrame";
import { VideoStill } from "./VideoStill";

// A video that stopped before it was done, over the last there was to see of it:
// where it got to or why, and another go.
export function AnswerVideoFailed({ video, onAgain }: { video: AnswerVideo; onAgain: () => void }) {
  const { video: actions, resolve } = useConversationScope();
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
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => actions?.remove(video.id)}
            className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X size={13} aria-hidden />
          </button>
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
