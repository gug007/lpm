import { useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { ReplyButton, ReplyDetail } from "../../conversation/replyFooter";
import { metaParts, metaProviderOf, type ReplyMeta } from "../../conversation/replyMeta";
import type { ConversationMenuItem } from "./ConversationMenu";
import { ConversationFooterPanel } from "./ConversationFooterPanel";
import { useConversationScope } from "./conversationScope";
import type { ReplyFooterChoice } from "./useReplyFooter";

// The footer panel a reply's ⋯ menu opens, beside the reply's footer row so
// the row stays in sight as its preview, and drawn on the conversation's
// surface, as the menu is. Pressing ⋯ while it's open closes it.
export function useFooterPanel({
  row,
  footer,
  meta,
  canRead,
  onMore,
}: {
  row: RefObject<HTMLElement | null>;
  footer: ReplyFooterChoice;
  meta?: ReplyMeta;
  canRead: boolean;
  onMore: (e: MouseEvent) => void;
}): { openMore: (e: MouseEvent) => void; customize: ConversationMenuItem; panel: ReactNode; open: boolean } {
  const { session, pin, fork, video } = useConversationScope();
  const offers = (item: ReplyButton) =>
    ({ copy: true, read: canRead, video: !!video, quote: true, fork: !!fork, pin: !!pin })[item];
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const openMore = (e: MouseEvent) => {
    if (anchor) setAnchor(null);
    else onMore(e);
  };
  const customize: ConversationMenuItem = {
    label: "Customize footer…",
    onClick: () => setAnchor(row.current),
    group: true,
  };
  let panel: ReactNode = null;
  if (anchor) {
    const host = anchor.closest<HTMLElement>(".conversation-surface");
    const parts = meta ? metaParts(metaProviderOf(session.provider), meta) : [];
    const samples: Partial<Record<ReplyDetail, string>> = Object.fromEntries(parts.map((p) => [p.item, p.text]));
    const shown = (
      <ConversationFooterPanel
        anchor={anchor}
        bounds={host}
        footer={footer}
        offers={offers}
        samples={samples}
        onClose={() => setAnchor(null)}
      />
    );
    panel = host ? createPortal(shown, host) : shown;
  }
  return { openMore, customize, panel, open: anchor !== null };
}
