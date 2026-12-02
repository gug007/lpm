import { useState, type MouseEvent } from "react";
import { ConversationMenu, type ConversationMenuAt, type ConversationMenuItem } from "./ConversationMenu";

// An entry's right-click menu: where it opened, and the menu to draw there.
export function useConversationMenu() {
  const [at, setAt] = useState<ConversationMenuAt | null>(null);
  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    setAt({ x: e.clientX, y: e.clientY });
  };
  const menu = (items: ConversationMenuItem[]) =>
    at && <ConversationMenu at={at} items={items} onClose={() => setAt(null)} />;
  return { onContextMenu, menu };
}
