import { useRef } from "react";
import { Ellipsis, Reply } from "lucide-react";
import { answerText } from "../../conversation/answerText";
import { replyMedia } from "../../conversation/replyMedia";
import type { ReplyMeta } from "../../conversation/replyMeta";
import type { ReplyMedia } from "../../conversation/types";
import { copyToClipboard } from "../../copyToClipboard";
import type { ConversationMenuItem } from "./ConversationMenu";
import { ConversationMarkdown } from "./ConversationMarkdown";
import { ConversationEntryActions } from "./ConversationEntryActions";
import { ConversationReplyMeta } from "./ConversationReplyMeta";
import { copyAction } from "./copyAction";
import { MediaMade } from "./media/MediaMade";
import { MediaShots } from "./media/MediaShots";
import { useMediaViewer } from "./media/useMediaViewer";
import { useConversationScope } from "./conversationScope";
import { useConversationMenu } from "./useConversationMenu";
import { useReadAloud } from "./useReadAloud";

// What the agent said, as the Markdown it wrote, with the files it names
// opening as they would from the terminal. A turn's reply keeps its
// actions under it, and a reply written in pieces shows its `lead` first, its
// actions taking it whole; the words before it show them while hovered. Their
// ⋯ menu holds what the buttons don't; a right-click menu holds everything.
// What lpm made for it shows large under its words, other pictures it names small after that.
export function ConversationAnswer({
  text,
  lead,
  reply,
  meta,
  media = NO_MEDIA,
}: {
  text: string;
  lead?: string[];
  reply?: boolean;
  meta?: ReplyMeta;
  media?: ReplyMedia[];
}) {
  const { quote, fork, forkCopy, scroller, resolve } = useConversationScope();
  const whole = answerText(text, lead);
  const shown = useRef<HTMLDivElement>(null);
  const { onContextMenu, onMore, fromMore, menu } = useConversationMenu();
  const shownText = () => shown.current?.innerText.trim() || whole;
  const readAloud = useReadAloud(shown, whole, scroller);
  const { made, named } = replyMedia(media, resolve);
  const { src, open, viewer } = useMediaViewer([...made, ...named]);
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
      {made.length > 0 && <MediaMade media={made} src={src} onOpen={open} />}
      {named.length > 0 && <MediaShots media={named} src={src} onOpen={(i) => open(made.length + i)} />}
      {viewer}
      <div className={reply ? "-ml-1.5 mt-1.5 flex min-w-0 items-center gap-2" : undefined}>
        <ConversationEntryActions
          inline={reply}
          className={reply ? "shrink-0" : "-top-3.5 right-0"}
          actions={[
            copyAction(shownText),
            ...(readAloud ? [readAloud] : []),
            { ...quoteIt, icon: Reply },
            { label: "More", icon: Ellipsis, onClick: onMore, expanded: fromMore },
          ]}
        />
        {reply && meta && <ConversationReplyMeta meta={meta} />}
      </div>
      {menu(
        fromMore
          ? [copyMarkdown, ...forks]
          : [copy, copyMarkdown, ...(readAloud ? [readAloud] : []), quoteIt, ...forks],
      )}
    </div>
  );
}

const NO_MEDIA: ReplyMedia[] = [];
