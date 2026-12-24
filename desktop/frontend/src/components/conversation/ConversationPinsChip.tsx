import { useState } from "react";
import { createPortal } from "react-dom";
import { Loader2 } from "lucide-react";
import { ConversationPinsMenu } from "./ConversationPinsMenu";
import { FAINT_FILL } from "./conversationScope";
import type { ChatPins } from "./useChatPins";

// How many messages the chat has pinned, on the prompt line: a click lists them,
// to go to or unpin. It turns while a pin's message is loaded back to.
export function ConversationPinsChip({ pins: { placed, finding, goTo, unpin } }: { pins: ChatPins }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const host = anchor?.closest<HTMLElement>(".conversation-surface") ?? null;
  const menu = anchor && (
    <ConversationPinsMenu
      anchor={anchor}
      bounds={host}
      placed={placed}
      onGo={(id) => {
        setAnchor(null);
        goTo(id);
      }}
      onUnpin={unpin}
      onClose={() => setAnchor(null)}
    />
  );
  return (
    <>
      <button
        type="button"
        title="Pinned messages"
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        aria-busy={finding !== null}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        className={`flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium tabular-nums hover:text-[var(--text-primary)] ${FAINT_FILL} ${
          anchor ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
        }`}
      >
        {finding !== null && <Loader2 size={11} aria-label="Finding the message" className="animate-spin" />}
        {placed.length === 1 ? "1 pin" : `${placed.length} pins`}
      </button>
      {menu && (host ? createPortal(menu, host) : menu)}
    </>
  );
}
