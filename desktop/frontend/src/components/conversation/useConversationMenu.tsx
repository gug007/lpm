import { useContext, useEffect, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { ConversationMenu, type ConversationMenuAt, type ConversationMenuItem } from "./ConversationMenu";
import { collapseChatLabel } from "./keptFolds";
import { ConversationKeptContext } from "./useKept";

const hostOf = (el: HTMLElement) => el.closest<HTMLElement>(".conversation-surface");

// An entry's menu: where it opened, and the menu to draw there. It's drawn on
// the conversation's surface, which gives it the terminal theme's colors,
// rather than in the entries' column, whose reader zoom would scale the spot it
// opens at. While the reader has folds open, it can shut them all, unless the
// menu isn't about an entry (`folds: false`).
export function useConversationMenu({ folds = true }: { folds?: boolean } = {}) {
  const kept = useContext(ConversationKeptContext);
  const [at, setAt] = useState<(ConversationMenuAt & { host: HTMLElement | null }) | null>(null);
  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    setAt({ x: e.clientX, y: e.clientY, host: hostOf(e.currentTarget as HTMLElement) });
  };
  // From the ⋯ button: a second press closes it.
  const onMore = (e: MouseEvent) => {
    const anchor = e.currentTarget as HTMLElement;
    setAt((was) => (was && "anchor" in was && was.anchor === anchor ? null : { anchor, host: hostOf(anchor) }));
  };
  // A menu at the pointer has nothing to follow, so scrolling the entries away
  // from under it closes it.
  useEffect(() => {
    if (!at || "anchor" in at || !at.host) return;
    const host = at.host;
    const close = () => setAt(null);
    host.addEventListener("scroll", close, true);
    return () => host.removeEventListener("scroll", close, true);
  }, [at]);
  const menu = (entry: ConversationMenuItem[]) => {
    if (!at) return null;
    const items = folds && kept?.anyOpen()
      ? [...entry, { label: "Collapse all", shortcut: collapseChatLabel(), group: true, onClick: () => kept.shut() }]
      : entry;
    const shown = <ConversationMenu at={at} bounds={at.host} items={items} onClose={() => setAt(null)} />;
    return at.host ? createPortal(shown, at.host) : shown;
  };
  return { onContextMenu, onMore, fromMore: at !== null && "anchor" in at, menu };
}
