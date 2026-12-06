import { EmptyState } from "../ui/EmptyState";
import { ConversationSkeleton } from "./ConversationSkeleton";
import { COLUMN } from "./conversationScope";

// A conversation before its first entries are in: grey lines, or why it couldn't be read.
export function ConversationLoading({ error, title, zoom }: { error?: string; title: string; zoom: number }) {
  return error ? (
    <div className="flex h-full items-center justify-center">
      <EmptyState title={title} body={error} />
    </div>
  ) : (
    <div className={`${COLUMN} h-full`} style={{ zoom }}>
      <ConversationSkeleton />
    </div>
  );
}
