import { Reply } from "lucide-react";
import { clockLabel } from "../../sendLater/time";
import { OWN_DIRECTION } from "../ownDirection";
import { useConversationScope } from "./conversationScope";

const BOX =
  "my-1 block w-full rounded-[10px] bg-[color-mix(in_srgb,var(--terminal-bg,var(--bg-primary))_55%,transparent)] px-2.5 py-1.5 text-left text-[13px] leading-[1.4] text-[var(--text-secondary)]";

// Lines quoted from a reply, as an inset that names the reply and goes back to
// it when it's still in the conversation.
export function ConversationPromptQuote({ text, prompt }: { text: string; prompt?: string }) {
  const { quoteSource, showItem } = useConversationScope();
  const source = prompt ? (quoteSource?.(text, prompt) ?? null) : null;
  const from = source ? [source.agent, source.at !== undefined && clockLabel(source.at)].filter(Boolean).join(" · ") : "";
  const body = (
    <>
      <span className="mb-0.5 flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
        <Reply size={11} aria-hidden="true" />
        {from || "Quote"}
      </span>
      <span className={`${OWN_DIRECTION} block whitespace-pre-wrap break-words`}>{text}</span>
    </>
  );
  if (!source || !showItem) return <div className={BOX}>{body}</div>;
  return (
    <button
      type="button"
      title="Show the reply"
      onClick={() => showItem(source.id)}
      className={`${BOX} transition-colors hover:bg-[color-mix(in_srgb,var(--terminal-bg,var(--bg-primary))_75%,transparent)]`}
    >
      {body}
    </button>
  );
}
