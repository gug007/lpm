import { Video } from "lucide-react";
import type { AnswerVideo } from "../../../conversation/answerVideo";
import { VideoProgressLine } from "../../VideoProgressLine";
import { VideoSteps } from "../../VideoSteps";
import { PILL_BUTTON, useConversationScope } from "../conversationScope";
import { AnswerVideoTile } from "./AnswerVideoTile";

// A video on its way: which of its four steps it's on, how far, and Stop.
export function AnswerVideoMaking({ video }: { video: AnswerVideo }) {
  const { video: actions } = useConversationScope();
  return (
    <AnswerVideoTile
      mark={<Video size={20} aria-hidden />}
      markClassName="bg-[color-mix(in_srgb,var(--accent-violet)_12%,transparent)] text-[var(--accent-violet)]"
      title="Making a video of this answer"
      actions={
        <button type="button" onClick={() => actions?.remove(video.id)} className={`${PILL_BUTTON} h-7 shrink-0`}>
          Stop
        </button>
      }
    >
      <VideoSteps video={video} className="my-0.5" />
      <VideoProgressLine video={video} className="text-[12px] leading-4" />
    </AnswerVideoTile>
  );
}
