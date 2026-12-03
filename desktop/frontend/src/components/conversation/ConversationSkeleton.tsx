import { FAINT_FILL, SURFACE } from "./conversationScope";

// The shape of a conversation while it loads, from the bottom where its newest
// entries will land, so nothing jumps when they do.
export function ConversationSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading the conversation"
      className="conversation-wait-in flex h-full flex-col justify-end pb-6 pt-4"
    >
      <div className="flex flex-col gap-2.5 motion-safe:animate-pulse">
        <span className={`h-[34px] w-[62%] self-end rounded-[18px] ${FAINT_FILL}`} />
        <span className={`h-8 rounded-lg ${SURFACE}`} />
        <span className={`h-8 rounded-lg ${SURFACE}`} />
        <span className={`h-8 w-4/5 rounded-lg ${SURFACE}`} />
        <span className={`h-3 w-[94%] rounded ${FAINT_FILL}`} />
        <span className={`h-3 w-[88%] rounded ${FAINT_FILL}`} />
        <span className={`h-3 w-[56%] rounded ${FAINT_FILL}`} />
      </div>
    </div>
  );
}
