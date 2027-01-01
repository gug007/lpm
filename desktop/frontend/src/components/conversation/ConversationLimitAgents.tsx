import { useState } from "react";
import { agentName, otherAgents } from "../../agentHandoff";
import type { AICLI } from "../../types";
import { ChevronDownIcon } from "../icons";
import { TabAgentList } from "../terminal/TabAgentList";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { PILL_BUTTON, QUIET_BUTTON, useConversationScope } from "./conversationScope";

/** Carries a conversation its plan's limit stopped on in another agent, as the
 *  terminal's limit bar does. */
export function ConversationLimitAgents({ onPick }: { onPick: (agent: AICLI) => void }) {
  const { session } = useConversationScope();
  const [first, ...more] = otherAgents(session.provider);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <button
        type="button"
        title="Saves this conversation to memory, then opens the agent with it"
        onClick={() => onPick(first)}
        className={PILL_BUTTON}
      >
        Continue in {agentName(first)}
      </button>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        className={QUIET_BUTTON}
      >
        Other agent
        <ChevronDownIcon />
      </button>
      {anchor && (
        <ContextMenuShell anchor={anchor} side="top" onClose={() => setAnchor(null)}>
          <TabAgentList agents={more} prefix="Continue in " onPick={onPick} onClose={() => setAnchor(null)} />
        </ContextMenuShell>
      )}
    </>
  );
}
