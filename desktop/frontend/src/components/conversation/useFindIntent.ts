import { useEffect } from "react";
import { takeFindIntent } from "../../store/conversationFindIntent";
import type { ConversationFind } from "./useConversationFind";

// A chat opened from a search across the project's chats opens find on the
// words it was found by, once it's on screen.
export function useFindIntent(find: ConversationFind, sessionId: string | undefined, active: boolean, onFocus: () => void) {
  const { show, search } = find;
  useEffect(() => {
    if (!active) return;
    const query = takeFindIntent(sessionId);
    if (!query) return;
    show();
    search(query);
    onFocus();
  }, [active, sessionId, show, search, onFocus]);
}
