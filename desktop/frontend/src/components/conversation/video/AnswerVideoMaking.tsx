import { Video } from "lucide-react";
import { ANSWER_VIDEO_STEPS, spentLabel, stepLabel, type AnswerVideo } from "../../../conversation/answerVideo";
import { useNow } from "../../../hooks/useNow";
import { PILL_BUTTON, useConversationScope } from "../conversationScope";
import { AnswerVideoTile } from "./AnswerVideoTile";

// A video on its way: which of its four steps it's on, for how long, and Stop.
export function AnswerVideoMaking({ video }: { video: AnswerVideo }) {
  const { video: actions } = useConversationScope();
  const now = useNow(true, 30_000);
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
      <span aria-hidden className="my-0.5 flex gap-1">
        {ANSWER_VIDEO_STEPS.map((step, i) => (
          <span key={step} className="h-[3px] flex-1 overflow-hidden rounded-sm bg-[color-mix(in_srgb,var(--text-primary)_16%,transparent)]">
            <span
              className="block h-full bg-[var(--accent-violet)] transition-[width] duration-500"
              style={{ width: i < video.step ? "100%" : i === video.step ? "50%" : "0%" }}
            />
          </span>
        ))}
      </span>
      <span className="truncate text-[12px] leading-4 text-[var(--text-muted)]">
        <span role="status">{stepLabel(video)}</span> · {spentLabel(video.startedAt, now)}
      </span>
    </AnswerVideoTile>
  );
}
