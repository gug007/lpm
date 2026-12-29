import { TriangleAlert, X } from "lucide-react";
import type { AnswerVideo } from "../../../conversation/answerVideo";
import { failedLabel } from "../../../videoProgress";
import { PILL_BUTTON, useConversationScope } from "../conversationScope";
import { AnswerVideoTile } from "./AnswerVideoTile";

// A video that stopped before it was done: where it got to or why, and another go.
export function AnswerVideoFailed({ video, onAgain }: { video: AnswerVideo; onAgain: () => void }) {
  const { video: actions } = useConversationScope();
  const why = failedLabel(video);
  return (
    <AnswerVideoTile
      mark={<TriangleAlert size={20} aria-hidden />}
      markClassName="bg-[color-mix(in_srgb,var(--accent-red)_12%,transparent)] text-[var(--accent-red-text)]"
      title="The video didn’t finish"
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
      <span title={why} className="truncate text-[12px] leading-4 text-[var(--text-muted)]">
        {why}
      </span>
    </AnswerVideoTile>
  );
}
