import { useMemo } from "react";
import type { AgentSessionRef } from "../agentSession";
import { askedSteps } from "../conversation/ask";
import type { ToolItem } from "../conversation/types";
import { useConversationFeed } from "../conversation/useConversationFeed";

// A tab with no conversation to read still shows what its screen asks.
export const UNREAD: AgentSessionRef = { provider: "claude", sessionId: "" };

export interface AskedSteps {
  steps: ToolItem[];
  /** They're all there is to know: the conversation was read, or can't be. */
  read: boolean;
}

/** The calls the question on an agent's screen may be about, read off its
 *  conversation while the question shows, or `once` ahead of it; none for one
 *  that can't be read. */
export function useAskedSteps(projectName: string, session: AgentSessionRef | null, once: boolean): AskedSteps {
  const { list } = useConversationFeed(projectName, session ?? UNREAD, { active: session !== null, live: true, once });
  const steps = useMemo(() => askedSteps(list.items), [list.items]);
  return { steps, read: session === null || list.loaded || list.error !== undefined };
}
