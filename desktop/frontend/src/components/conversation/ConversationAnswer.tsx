import { useId, useRef, useState } from "react";
import { Ellipsis, GitFork, Quote } from "lucide-react";
import { answerText } from "../../conversation/answerText";
import { useCompactChat } from "../../conversation/chatDensity";
import { footerWaits } from "../../conversation/replyFooter";
import { replyMedia } from "../../conversation/replyMedia";
import type { ReplyMeta } from "../../conversation/replyMeta";
import type { ReplyMedia } from "../../conversation/types";
import { copyToClipboard } from "../../copyToClipboard";
import { useNewestReply } from "../../tts/newestReply";
import { copyableText } from "../copyableText";
import type { ConversationMenuItem } from "./ConversationMenu";
import { ConversationMarkdown } from "./ConversationMarkdown";
import { ConversationEntryActions } from "./ConversationEntryActions";
import { ConversationChangedFiles } from "./ConversationChangedFiles";
import { ConversationNextSteps } from "./ConversationNextSteps";
import { ConversationPinMark } from "./ConversationPinMark";
import { ConversationReplyMeta } from "./ConversationReplyMeta";
import { copyAction } from "./copyAction";
import { MediaMade } from "./media/MediaMade";
import { MediaShots } from "./media/MediaShots";
import { useMediaViewer } from "./media/useMediaViewer";
import { TABLE_ROOM, useConversationScope } from "./conversationScope";
import { createNextStepsFound, NextStepsContext } from "./nextStepsFound";
import { useConversationMenu } from "./useConversationMenu";
import { useFooterPanel } from "./useFooterPanel";
import { useKept } from "./useKept";
import { useMessagePin } from "./useMessagePin";
import { useAnswerVideo } from "./video/useAnswerVideo";
import { ReadAloudCard } from "./ReadAloudCard";
import { useReadAloud } from "./useReadAloud";
import { useReplyFooter } from "./useReplyFooter";

// What the agent said, as the Markdown it wrote, with the files it names
// opening as they would from the terminal. A turn's reply keeps its
// actions under it, and a reply written in pieces shows its `lead` first, its
// actions taking it whole; the words before it show them while hovered. Their
// ⋯ menu holds what the buttons don't; a right-click menu holds everything.
// Which buttons and details a reply's row shows, and when, is the reader's
// choice (replyFooter.ts), made from that ⋯ menu.
// A reply's line says what its turn came to; the files it changed open under it.
// What lpm made for it shows large under its words, other pictures it names small after that.
// A video explaining it, while it's made and once it's ready, comes after its row.
// The newest reply ends with the next steps it offers, as buttons.
// Words selected in it offer a bar of their own (ConversationSelectionBar).
// In the compact chat, words in the middle of a turn keep one ⋯ in the column's
// margin, holding the rest, so nothing covers their last line.
export function ConversationAnswer({
  id,
  at,
  text,
  lead,
  leadIds,
  reply,
  latest,
  meta,
  media = NO_MEDIA,
}: {
  /** The entry's: keeps whether its changed files are open, and a fork from here ends with its turn. */
  id?: string;
  at?: number;
  text: string;
  lead?: string[];
  leadIds?: string[];
  reply?: boolean;
  /** The conversation's newest reply. */
  latest?: boolean;
  meta?: ReplyMeta;
  media?: ReplyMedia[];
}) {
  const { quote, fork, forkCopy, scroller, resolve, origin } = useConversationScope();
  const whole = answerText(text, lead);
  const shown = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const { onContextMenu, onMore, fromMore, menu } = useConversationMenu();
  const shownText = () => (shown.current ? copyableText(shown.current).trim() : "") || whole;
  const readAloud = useReadAloud(shown, whole, scroller, origin);
  useNewestReply(scroller, whole, (latest && readAloud?.start) || null);
  const pin = useMessagePin({ id, at, text: whole }, leadIds);
  const { made, sounds, named } = replyMedia(media, resolve);
  const { src, open, viewer } = useMediaViewer([...made, ...named]);
  const copy: ConversationMenuItem = { label: "Copy", onClick: () => void copyToClipboard(shownText()) };
  const quoteIt: ConversationMenuItem = { label: "Quote in reply", onClick: () => quote(whole) };
  const copyMarkdown: ConversationMenuItem = { label: "Copy as Markdown", onClick: () => void copyToClipboard(whole) };
  const forkIt = fork && id ? { label: "Fork session", onClick: () => fork(id) } : null;
  const copyIt = forkCopy && id ? { label: "Fork into copy", onClick: () => forkCopy(id) } : null;
  const forks = (...items: (ConversationMenuItem | null)[]) =>
    items.filter((item) => item !== null).map((item, i) => (i === 0 ? { ...item, group: true } : item));
  const video = useAnswerVideo(id, reply);
  const footer = useReplyFooter();
  const [filesOpen, setFilesOpen] = useKept(id && `files:${id}`);
  const files = reply && footer.shown.files ? meta?.files : undefined;
  const filesId = useId();
  const { openMore, customize, panel, open: customizing } = useFooterPanel({
    row,
    footer,
    meta,
    canRead: readAloud !== null,
    onMore,
  });
  const [nextSteps] = useState(createNextStepsFound);
  const compact = useCompactChat();
  const gutter = compact && !reply;
  const inRow = gutter
    ? { copy: false, read: false, video: false, quote: false, fork: false, pin: false }
    : {
        copy: !reply || footer.shown.copy,
        read: !reply || footer.shown.read,
        video: footer.shown.video,
        quote: !reply || footer.shown.quote,
        fork: !!reply && footer.shown.fork,
        pin: footer.shown.pin,
      };
  const pinIt = pin.item ? [pin.item] : [];
  const tucked = [
    ...(inRow.pin ? [] : pinIt),
    ...(inRow.copy ? [] : [copy]),
    ...(readAloud && !inRow.read ? [readAloud] : []),
    ...(video.item && !inRow.video ? [video.item] : []),
    ...(inRow.quote ? [] : [quoteIt]),
  ];
  const waits =
    reply && footerWaits(footer.show, !!latest) && !fromMore && !customizing && !readAloud?.active
      ? " opacity-0 transition-opacity group-focus-within/entry:opacity-100 group-hover/entry:opacity-100"
      : "";
  return (
    <div
      data-entry={id}
      onContextMenu={(e) => {
        if (!window.getSelection()?.toString()) onContextMenu(e);
      }}
      className={`group/entry relative min-w-0 text-[var(--text-primary)] ${compact ? "leading-normal" : "leading-[1.55]"}`}
    >
      <ConversationPinMark pin={pin} />
      <div ref={shown} data-answer className={`${TABLE_ROOM} ${lead ? "flex flex-col gap-2.5" : ""}`}>
        {lead?.map((piece, i) => (
          <div key={i} data-entry={leadIds?.[i]}>
            <ConversationMarkdown text={piece} answer />
          </div>
        ))}
        <NextStepsContext.Provider value={latest ? nextSteps : null}>
          <ConversationMarkdown text={text} answer followUps={reply} />
        </NextStepsContext.Provider>
      </div>
      {made.length + sounds.length > 0 && <MediaMade media={made} sounds={sounds} src={src} onOpen={open} />}
      {named.length > 0 && <MediaShots media={named} src={src} onOpen={(i) => open(made.length + i)} />}
      {viewer}
      <div ref={row} className={reply ? `-ml-1.5 mt-1.5 flex min-w-0 items-center gap-2${waits}` : undefined}>
        <ConversationEntryActions
          inline={reply}
          className={reply ? "shrink-0" : gutter ? "-top-1 left-full ml-0.5" : "-top-3.5 right-0"}
          actions={[
            ...(inRow.copy ? [copyAction(shownText)] : []),
            ...(readAloud && inRow.read
              ? [{ ...readAloud, card: <ReadAloudCard reading={!!readAloud.active} onRead={readAloud.onClick} origin={origin} /> }]
              : []),
            ...(video.action && inRow.video ? [video.action] : []),
            ...(inRow.quote ? [{ ...quoteIt, icon: Quote }] : []),
            ...(forkIt && inRow.fork ? [{ ...forkIt, icon: GitFork }] : []),
            ...(pin.action && inRow.pin ? [pin.action] : []),
            { label: "More", icon: Ellipsis, onClick: openMore, expanded: fromMore || customizing },
          ]}
        />
        {reply && meta && (
          <ConversationReplyMeta
            meta={meta}
            shown={footer.shown}
            filesOpen={filesOpen}
            filesId={filesId}
            onFiles={() => setFilesOpen(!filesOpen)}
          />
        )}
      </div>
      {files && filesOpen && (
        <div id={filesId} className="mt-2">
          <ConversationChangedFiles id={`allFiles:${id}`} files={files} undo={meta?.undo} />
        </div>
      )}
      {video.figure}
      {latest && id && <ConversationNextSteps reply={id} found={nextSteps} />}
      {menu(
        fromMore
          ? [...tucked, copyMarkdown, ...forks(inRow.fork ? null : forkIt, copyIt), ...(reply ? [customize] : [])]
          : [
              ...pinIt,
              copy,
              copyMarkdown,
              ...(readAloud ? [readAloud] : []),
              ...(video.item ? [video.item] : []),
              quoteIt,
              ...forks(forkIt, copyIt),
            ],
      )}
      {panel}
    </div>
  );
}

const NO_MEDIA: ReplyMedia[] = [];
