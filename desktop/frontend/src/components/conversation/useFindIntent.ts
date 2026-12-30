import { useEffect, useRef, useState } from "react";
import type { ConversationFeed } from "../../conversation/useConversationFeed";
import { findIntents, type FindIntent } from "../../store/conversationFindIntent";
import type { ConversationFind } from "./useConversationFind";
import { FIND_DRAWS } from "./useFindFurtherBack";

// A chat opened from a search across the project's chats opens find on the
// words it was found by, once it's on screen, at the entry whose line was
// picked: one further back than what's loaded is loaded back to first. Without
// one, or with one that's gone, it's on the latest match.
export function useFindIntent(
  find: ConversationFind,
  sessionId: string | undefined,
  active: boolean,
  onFocus: () => void,
  { list, loadingEarlier, lookBack }: Pick<ConversationFeed, "list" | "loadingEarlier" | "lookBack">,
  goFar: (id: string) => void,
) {
  const [intent, setIntent] = useState<FindIntent | null>(null);
  useEffect(() => {
    if (!active) return;
    const take = () => {
      const taken = sessionId ? findIntents.take(sessionId) : null;
      if (taken) setIntent(taken);
    };
    take();
    return findIntents.on(take);
  }, [active, sessionId]);

  const latest = useRef({ find, onFocus, lookBack, goFar });
  latest.current = { find, onFocus, lookBack, goFar };
  const { loaded, items } = list;
  useEffect(() => {
    if (!intent || !active || !loaded || loadingEarlier) return;
    setIntent(null);
    const { query, item } = intent;
    const open = (at?: string) => {
      const { find, onFocus } = latest.current;
      find.show();
      find.search(query);
      find.aim(at ? { entry: at } : "latest");
      onFocus();
    };
    if (!item || items.some(({ id }) => id === item)) return open(item);
    void latest.current.lookBack({ entry: item }).then((back) => {
      if (!back?.id) return open();
      if (back.entries > FIND_DRAWS) latest.current.goFar(item);
      else open(item);
      back.show();
    });
  }, [intent, active, loaded, items, loadingEarlier]);
}
