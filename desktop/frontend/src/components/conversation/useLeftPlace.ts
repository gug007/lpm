import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { keepLeftPlace, leftPlace, type LeftPlace } from "../../conversation/leftPlace";
import type { ConversationFeed } from "../../conversation/useConversationFeed";
import { newsOpened, useAgentNews } from "../../store/agentNews";
import { findIntents } from "../../store/conversationFindIntent";
import type { ChatView } from "../../store/settings";
import { useTTSStore } from "../../store/tts";
import type { ConversationRowsPlace } from "./ConversationRows";
import type { KeptFolds } from "./keptFolds";

const readAloud = (terminalId: string) => {
  const { status, origin } = useTTSStore.getState();
  return status !== "idle" && origin?.terminalId === terminalId;
};

// A place still not loaded back to by then is given up: what's new can wait no longer.
const LOOK_MS = 3000;

/**
 * Where the reader left this tab's chat, for it to open at once it's on screen,
 * and whether it can open: what's loaded has to reach back that far. No place
 * when it opens for words of its own: those of a search, those being read
 * aloud, or its agent's news. `forget` lets it go, for the chat to open as any other.
 */
export function useLeftPlace(
  tab: string,
  terminalId: string,
  sessionId: string,
  view: ChatView,
  active: boolean,
  { list, look }: ConversationFeed,
): { left: LeftPlace | undefined; reached: boolean; forget: () => void } {
  const [left, setLeft] = useState(() => {
    if (findIntents.has(sessionId) || readAloud(terminalId) || newsOpened(useAgentNews.getState(), terminalId)) return undefined;
    const place = leftPlace(tab, sessionId);
    return place?.view === view ? place : undefined;
  });
  const forget = useCallback(() => setLeft(undefined), []);
  const [looked, setLooked] = useState(false);
  const entry = left?.entry;
  const there = looked || !list.more || list.items.some((item) => item.id === entry);
  const reached = !left || (active && there);

  const latest = useRef(look);
  latest.current = look;
  useEffect(() => {
    if (!list.loaded || !active || entry === undefined) return;
    // Opened at once: a list read afresh later opens as any other does.
    if (there) return forget();
    let wanted = true;
    const done = () => {
      wanted = false;
      setLooked(true);
    };
    const late = setTimeout(done, LOOK_MS);
    latest
      .current({ entry }, () => wanted)
      .then((back) => wanted && back?.id !== undefined && back.show())
      .catch(() => {})
      .finally(() => wanted && done());
    return () => {
      wanted = false;
      clearTimeout(late);
    };
  }, [list.loaded, active, there, entry, forget]);

  return { left, reached, forget };
}

/** Keeps the reader's place as the chat goes out of sight, for the next time it opens. */
export function useKeepLeftPlace(
  tab: string,
  sessionId: string,
  active: boolean,
  place: RefObject<ConversationRowsPlace | null>,
  folds: KeptFolds,
  now: { atEnd: boolean; newest: string | undefined; since: string | null; view: ChatView; zoom: number },
): void {
  const latest = useRef(now);
  latest.current = now;
  useLayoutEffect(() => {
    if (!active) return;
    return () => {
      const at = place.current?.leaving();
      if (!at) return;
      const { atEnd, newest, since, view, zoom } = latest.current;
      keepLeftPlace(
        tab,
        atEnd ? null : { ...at, top: at.top / zoom, sessionId, newest: since ?? newest, view, folds: folds.copy() },
      );
    };
  }, [tab, sessionId, active, place, folds]);
}
