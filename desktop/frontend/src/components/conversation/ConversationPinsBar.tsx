import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { List, Loader2 } from "lucide-react";
import { forkWhen } from "../../conversation/rowLabels";
import { ConversationPinsMenu } from "./ConversationPinsMenu";
import type { ConversationRowsPlace } from "./ConversationRows";
import { COLUMN, HAIRLINE } from "./conversationScope";
import type { ChatPins } from "./useChatPins";
import { usePinAbove } from "./usePinAbove";

// Past this many, gaps between the ticks would leave no room for the ticks.
const CROWDED = 12;

// The pinned message above where the reader is, across the top of the chat: a
// click goes to it, and again to the one before. A tick on the left for each
// pin, and the list button shows them all.
export function ConversationPinsBar({
  pins,
  scroller,
  place,
  zoom,
}: {
  pins: ChatPins;
  scroller: RefObject<HTMLDivElement | null>;
  place: RefObject<ConversationRowsPlace | null>;
  zoom: number;
}) {
  const { placed, finding, goTo, unpin } = pins;
  const bar = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const shown = usePinAbove(scroller, place, placed);

  // It takes its height from the chat's, whose top moves down with it: what's on
  // screen stays where it is.
  useLayoutEffect(() => {
    const height = bar.current?.offsetHeight ?? 0;
    const move = (by: number) => place.current?.toOffset((scroller.current?.scrollTop ?? 0) + by);
    move(height);
    return () => move(-height);
  }, [scroller, place]);

  if (!shown) return null;
  const { pin } = shown;
  const number = placed.indexOf(shown) + 1;
  const count = `${number} of ${placed.length}`;
  const below = pin.preview || (pin.at !== undefined ? forkWhen(pin.at) : "");
  const host = anchor?.closest<HTMLElement>(".conversation-surface") ?? null;
  const menu = anchor && (
    <ConversationPinsMenu
      anchor={anchor}
      bounds={host}
      placed={placed}
      shown={pin.id}
      onGo={(id) => {
        setAnchor(null);
        goTo(id);
      }}
      onUnpin={unpin}
      onClose={() => setAnchor(null)}
    />
  );
  return (
    <div
      ref={bar}
      role="region"
      aria-label="Pinned messages"
      className={`relative z-20 shrink-0 border-b bg-[var(--terminal-bg)] ${HAIRLINE}`}
    >
      <div className={`${COLUMN} flex items-center gap-2`} style={{ zoom }}>
        <button
          type="button"
          onClick={() => goTo(pin.id)}
          title="Go to this pin"
          aria-label={`Go to pin ${count}: ${pin.label}`}
          aria-busy={finding !== null}
          className="group flex h-12 min-w-0 flex-1 items-center gap-3 text-left outline-none"
        >
          <span aria-hidden="true" className={`flex h-8 w-[3px] shrink-0 flex-col ${placed.length > CROWDED ? "" : "gap-0.5"}`}>
            {placed.map((p) => (
              <span
                key={p.pin.id}
                className={`min-h-0 flex-1 rounded-sm ${p === shown ? "bg-[var(--accent-blue)]" : "bg-[color-mix(in_srgb,var(--text-primary)_25%,transparent)]"}`}
              />
            ))}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold leading-[18px] text-[var(--text-primary)] group-hover:text-[var(--accent-blue)] group-focus-visible:text-[var(--accent-blue)]">
              {pin.label}
            </span>
            {below && <span className="block truncate text-[12.5px] leading-4 text-[var(--text-muted)]">{below}</span>}
          </span>
        </button>
        {finding ? (
          <Loader2 size={13} aria-label="Finding the message" className="shrink-0 animate-spin text-[var(--text-muted)]" />
        ) : (
          placed.length > 1 && <span className="shrink-0 text-xs tabular-nums text-[var(--text-muted)]">{count}</span>
        )}
        <button
          type="button"
          aria-label="All pins"
          title="All pins"
          aria-haspopup="menu"
          aria-expanded={anchor !== null}
          onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
          className={`-mr-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${
            anchor ? "bg-[var(--bg-hover)] text-[var(--text-primary)]" : "text-[var(--text-muted)]"
          }`}
        >
          <List size={15} aria-hidden="true" />
        </button>
      </div>
      {menu && (host ? createPortal(menu, host) : menu)}
    </div>
  );
}
