import { useEffect, useRef, useState } from "react";
import type { ConversationFeed } from "../../conversation/useConversationFeed";
import { takeFindIntent } from "../../store/conversationFindIntent";
import type { ConversationFind } from "./useConversationFind";

// Find draws every entry it looks through, so one further back than this many
// is gone to with find shut.
const FIND_DRAWS = 400;

// A chat opened from a search across the project's chats opens find on the
// words it was found by, once it's on screen. Said further back than what it
// shows, they're looked for there, and the reader is brought to them.
export function useFindIntent(
  find: ConversationFind,
  sessionId: string | undefined,
  active: boolean,
  onFocus: () => void,
  { list, loadingEarlier, lookBack }: Pick<ConversationFeed, "list" | "loadingEarlier" | "lookBack">,
  showItem: (id: string) => void,
) {
  const { show, search, matches } = find;
  const [sought, setSought] = useState<string | null>(null);
  const [far, setFar] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return;
    const query = takeFindIntent(sessionId);
    if (!query) return;
    show();
    search(query);
    setSought(query);
    onFocus();
  }, [active, sessionId, show, search, onFocus]);

  const latest = useRef({ find, lookBack });
  latest.current = { find, lookBack };
  useEffect(() => {
    if (sought === null || !active || !list.loaded || loadingEarlier) return;
    const wanted = () => latest.current.find.open && latest.current.find.query === sought;
    // Find looks through what was just drawn in this same frame, before this.
    const frame = requestAnimationFrame(async () => {
      setSought(null);
      if (!wanted() || matches.current.length > 0) return;
      const back = await latest.current.lookBack(sought);
      if (!back?.id || !wanted()) return;
      if (back.entries > FIND_DRAWS) {
        latest.current.find.close();
        setFar(back.id);
      }
      back.show();
    });
    return () => cancelAnimationFrame(frame);
  }, [sought, active, matches, list, loadingEarlier]);

  useEffect(() => {
    if (far === null || !list.items.some((item) => item.id === far)) return;
    setFar(null);
    showItem(far);
  }, [far, list.items, showItem]);
}
