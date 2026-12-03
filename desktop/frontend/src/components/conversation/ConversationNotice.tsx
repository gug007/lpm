import { FoldVertical } from "lucide-react";

const COMPACTED = "Conversation compacted";

// What happened to the conversation itself: interrupted, compacted. After a
// compaction the agent no longer sees what's above, which a band says.
export function ConversationNotice({ text }: { text: string }) {
  if (text !== COMPACTED) return <p className="text-center text-xs text-[var(--text-muted)]">{text}</p>;
  return (
    <p className="flex items-start gap-2.5 rounded-[10px] bg-[color-mix(in_srgb,var(--accent-blue)_9%,transparent)] px-3 py-2 text-[12.5px] leading-[1.45] text-[var(--text-secondary)]">
      <FoldVertical size={14} aria-hidden="true" className="mt-px shrink-0 text-[var(--accent-blue)]" />
      <span>
        <span className="font-semibold text-[var(--text-primary)]">Context compacted.</span> The agent now works from a
        summary of everything above.
      </span>
    </p>
  );
}
