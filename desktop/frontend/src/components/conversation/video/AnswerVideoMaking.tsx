import type { AnswerVideo } from "../../../conversation/answerVideo";
import { useGallerySrc } from "../../gallery/useGallerySrc";
import { PILL_BUTTON, useConversationScope } from "../conversationScope";
import { AnswerVideoFrame } from "./AnswerVideoFrame";
import { VideoMakingFrame } from "./VideoMakingFrame";

// A video on its way, in the player it will be, and Stop.
export function AnswerVideoMaking({ video }: { video: AnswerVideo }) {
  const { video: actions, resolve } = useConversationScope();
  const src = useGallerySrc();
  return (
    <AnswerVideoFrame
      caption={<span className="min-w-0 flex-1 truncate">Making a video of this answer</span>}
      actions={
        <button type="button" onClick={() => actions?.remove(video.id)} className={`${PILL_BUTTON} h-7 shrink-0`}>
          Stop
        </button>
      }
    >
      <VideoMakingFrame video={video} still={video.still ? src(resolve(video.still)) : null} since={video.startedAt} />
    </AnswerVideoFrame>
  );
}
