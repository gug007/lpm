import { X } from "lucide-react";
import { useConversationScope } from "../conversationScope";

// Takes away what's said of a video that didn't finish.
export function DismissVideoButton({ id }: { id: string }) {
  const { video: actions } = useConversationScope();
  return (
    <button
      type="button"
      aria-label="Dismiss"
      onClick={() => actions?.remove(id)}
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
    >
      <X size={13} aria-hidden />
    </button>
  );
}
