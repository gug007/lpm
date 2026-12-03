import type { PendingPrompt } from "../../conversation/pending";
import { BUBBLE } from "./conversationScope";

// A prompt sent from here that the agent hasn't written down yet: dimmed, as
// on lpm Link, until the conversation has it.
export function ConversationPendingPrompt({ prompt }: { prompt: PendingPrompt }) {
  return (
    <div className="flex flex-col items-end gap-1 pl-[18%]">
      <div
        className={`line-clamp-[12] max-w-full whitespace-pre-wrap break-words rounded-[18px] px-3.5 py-2 text-sm leading-[1.45] text-[var(--text-primary)] opacity-60 ${BUBBLE}`}
      >
        {prompt.text}
      </div>
      <span className="pr-1.5 text-[11px] text-[var(--text-muted)]">{prompt.queued ? "Queued" : "Sending…"}</span>
    </div>
  );
}
