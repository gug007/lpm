import { useRef } from "react";
import { Ellipsis, Reply } from "lucide-react";
import { copyToClipboard } from "../../copyToClipboard";
import type { ConversationMenuItem } from "./ConversationMenu";
import { ConversationMarkdown } from "./ConversationMarkdown";
import { ConversationEntryActions } from "./ConversationEntryActions";
import { copyAction } from "./copyAction";
import { useConversationScope } from "./conversationScope";
import { useConversationMenu } from "./useConversationMenu";
import { useReadAloud } from "./useReadAloud";

// What the agent said, as the Markdown it wrote, with the files it names
// opening as they would from the terminal. A turn's reply keeps its
// actions under it, and a reply written in pieces shows its `lead` first, its
// actions taking it whole; the words before it show them while hovered. Their
// ⋯ menu holds what the buttons don't; a right-click menu holds everything.
export function ConversationAnswer({ text, lead, reply }: { text: string; lead?: string[]; reply?: boolean }) {
  const { quote, fork, forkCopy, scroller } = useConversationScope();
  const whole = lead ? [...lead, text].join("\n\n") : text;
  const shown = useRef<HTMLDivElement>(null);
  const { onContextMenu, onMore, fromMore, menu } = useConversationMenu();
  const shownText = () => shown.current?.innerText.trim() || whole;
  const readAloud = useReadAloud(shown, whole, scroller);
  const copy: ConversationMenuItem = { label: "Copy", onClick: () => void copyToClipboard(shownText()) };
  const quoteIt: ConversationMenuItem = { label: "Quote in reply", onClick: () => quote(whole) };
  const copyMarkdown: ConversationMenuItem = { label: "Copy as Markdown", onClick: () => void copyToClipboard(whole) };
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
      <div ref={shown} className={lead ? "flex flex-col gap-2.5" : undefined}>
        {lead?.map((piece, i) => <ConversationMarkdown key={i} text={piece} />)}
        <ConversationMarkdown text={text} />
      </div>
      <ConversationEntryActions
        inline={reply}
        className={reply ? "-ml-1.5 mt-1.5" : "-top-3.5 right-0"}
        actions={[
          copyAction(shownText),
          ...(readAloud ? [readAloud] : []),
          { ...quoteIt, icon: Reply },
          { label: "More", icon: Ellipsis, onClick: onMore, expanded: fromMore },
        ]}
      />
      {menu(
        fromMore
          ? [copyMarkdown, ...forks]
          : [copy, copyMarkdown, ...(readAloud ? [readAloud] : []), quoteIt, ...forks],
      )}
    </div>
  );
}
