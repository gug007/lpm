import { useAgentTabView } from "../conversation/agentTabView";
import { contextLow } from "../conversation/contextMeter";
import { useConversationUsage } from "../store/conversationUsage";
import { ContextRing } from "./conversation/ContextRing";
import { ConversationContextCard } from "./conversation/ConversationContextCard";
import { Tooltip } from "./ui/Tooltip";

// Beside the model button while a tab shows its conversation: how much of the
// agent's context window is left, which the terminal's status line says and
// the conversation otherwise wouldn't. Its card says the rest.
export function ComposerContextRing({ tab }: { tab: string }) {
  const view = useAgentTabView();
  const read = useConversationUsage(tab);
  if (view !== "conversation" || !read) return null;
  const low = contextLow(read.usage);
  return (
    <Tooltip content={<ConversationContextCard read={read} />} wide flush side="top" align="end" delay={150}>
      <span
        tabIndex={0}
        aria-label={`Context ${read.usage.left}% left`}
        className={`flex h-7 items-center gap-1 rounded-md px-1.5 text-xs tabular-nums outline-none hover:bg-[var(--composer-hover-bg)] focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)] ${
          low ? "text-[var(--accent-amber-text)]" : "text-[var(--composer-fg-muted)]"
        }`}
      >
        <ContextRing left={read.usage.left} low={low} />
        {read.usage.left}%
      </span>
    </Tooltip>
  );
}
