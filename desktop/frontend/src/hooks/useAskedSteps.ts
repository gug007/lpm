import { useMemo } from "react";
import type { AgentSessionRef } from "../agentSession";
import { askedSteps } from "../conversation/ask";
import type { ToolItem } from "../conversation/types";
import { useConversationFeed } from "../conversation/useConversationFeed";

// A tab with no conversation to read still shows what its screen asks.
export const UNREAD: AgentSessionRef = { provider: "claude", sessionId: "" };

/** The calls the question on an agent's screen may be about, read off its
 *  conversation while the question shows; none for one that can't be read. */
export function useAskedSteps(projectName: string, session: AgentSessionRef | null): ToolItem[] {
  const { list } = useConversationFeed(projectName, session ?? UNREAD, { active: session !== null, live: true });
  return useMemo(() => askedSteps(list.items), [list.items]);
}
