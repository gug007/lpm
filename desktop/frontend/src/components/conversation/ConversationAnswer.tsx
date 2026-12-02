import { useRef } from "react";
import { copyToClipboard } from "../../copyToClipboard";
import { MessageMarkdown } from "../MessageMarkdown";
import { useConversationScope } from "./conversationScope";
import { useConversationMenu } from "./useConversationMenu";

// What the agent said, as the Markdown it wrote.
export function ConversationAnswer({ text }: { text: string }) {
  const { quote } = useConversationScope();
  const shown = useRef<HTMLDivElement>(null);
  const { onContextMenu, menu } = useConversationMenu();
  return (
    <div
      ref={shown}
      onContextMenu={(e) => {
        if (!window.getSelection()?.toString()) onContextMenu(e);
      }} className="min-w-0 leading-[1.55] text-[var(--text-primary)]">
      <MessageMarkdown text={text} />
      {menu([
        { label: "Copy", onClick: () => void copyToClipboard(shown.current?.innerText.trim() || text) },
        { label: "Copy as Markdown", onClick: () => void copyToClipboard(text) },
        { label: "Quote in reply", onClick: () => quote(text) },
      ])}
    </div>
  );
}
