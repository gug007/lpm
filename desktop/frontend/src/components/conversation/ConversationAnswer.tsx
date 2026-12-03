import { useRef } from "react";
import { Copy, Ellipsis, Reply } from "lucide-react";
import { copyToClipboard } from "../../copyToClipboard";
import type { ConversationMenuItem } from "./ConversationMenu";
import { ConversationMarkdown } from "./ConversationMarkdown";
import { ConversationEntryActions } from "./ConversationEntryActions";
import { useConversationScope } from "./conversationScope";
import { useConversationMenu } from "./useConversationMenu";

// What the agent said, as the Markdown it wrote, with the files it names
// opening as they would from the terminal. A turn's reply keeps its
// actions under it; the words before it show them while hovered. Their ⋯ menu
// holds what the buttons don't; a right-click menu holds everything.
export function ConversationAnswer({ text, reply }: { text: string; reply?: boolean }) {
  const { quote, fork, forkCopy } = useConversationScope();
  const shown = useRef<HTMLDivElement>(null);
  const { onContextMenu, onMore, fromMore, menu } = useConversationMenu();
  const copy: ConversationMenuItem = {
    label: "Copy",
    onClick: () => void copyToClipboard(shown.current?.innerText.trim() || text),
  };
  const quoteIt: ConversationMenuItem = { label: "Quote in reply", onClick: () => quote(text) };
  const copyMarkdown: ConversationMenuItem = { label: "Copy as Markdown", onClick: () => void copyToClipboard(text) };
  const forks: ConversationMenuItem[] = [
    ...(fork ? [{ label: "Fork session", onClick: fork }] : []),
    ...(forkCopy ? [{ label: "Fork into copy", onClick: forkCopy }] : []),
  ].map((item, i) => (i === 0 ? { ...item, group: true } : item));
  return (
    <div
      onContextMenu={(e) => {
        if (!window.getSelection()?.toString()) onContextMenu(e);
      }}
      className="group/entry relative min-w-0 leading-[1.55] text-[var(--text-primary)]"
    >
      <div ref={shown}>
        <ConversationMarkdown text={text} />
      </div>
      <ConversationEntryActions
        inline={reply}
        className={reply ? "-ml-1.5 mt-1.5" : "-top-3.5 right-0"}
        actions={[
          { ...copy, icon: Copy },
          { ...quoteIt, icon: Reply },
          { label: "More", icon: Ellipsis, onClick: onMore, expanded: fromMore },
        ]}
      />
      {menu(
        fromMore
          ? [copyMarkdown, ...forks]
          : [copy, copyMarkdown, quoteIt, ...forks],
      )}
    </div>
  );
}
