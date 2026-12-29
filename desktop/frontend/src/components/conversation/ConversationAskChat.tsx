import { MessageSquare } from "lucide-react";
import type { MouseEvent } from "react";
import type { AgentDialogOption } from "../../agentDialog";

/** "Chat about this", which answers nothing: a quiet way out under the answers,
 *  with the number key that also takes it. */
export function ConversationAskChat({
  option,
  compact = false,
  disabled = false,
  onPick,
}: {
  option: AgentDialogOption;
  compact?: boolean;
  disabled?: boolean;
  onPick: (e: MouseEvent) => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      title="Close the question and reply in a message"
      aria-keyshortcuts={compact ? undefined : option.key}
      data-highlighted={option.selected || undefined}
      onClick={onPick}
      className={`-ml-1.5 inline-flex shrink-0 items-center gap-1.5 rounded-[7px] px-1.5 font-medium hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] hover:text-[var(--text-primary)] disabled:opacity-50 ${compact ? "h-6 text-[11.5px]" : "h-7 text-[12.5px]"} ${
        option.selected ? "text-[var(--accent-amber-text)]" : "text-[var(--text-secondary)]"
      }`}
    >
      <MessageSquare size={compact ? 12 : 13} aria-hidden="true" />
      {option.label} instead
    </button>
  );
}
