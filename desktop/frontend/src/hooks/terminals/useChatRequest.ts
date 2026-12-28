import { useCallback, useEffect, useState } from "react";
import type { AgentSessionSummary } from "../../agentSessions";

type OpenChat = (session: AgentSessionSummary, query: string) => void;

// A chat the palette found, opened in the project it belongs to: once its tabs are
// in, one of which may hold the chat, and right away in a project with none.
export function useChatRequest(tabsComing: boolean, openChat: OpenChat): OpenChat {
  const [request, setRequest] = useState<{ session: AgentSessionSummary; query: string } | null>(null);
  useEffect(() => {
    if (!request || tabsComing) return;
    setRequest(null);
    openChat(request.session, request.query);
  }, [request, tabsComing, openChat]);
  return useCallback((session, query) => setRequest({ session, query }), []);
}
