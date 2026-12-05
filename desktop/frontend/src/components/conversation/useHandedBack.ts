import { useEffect, useRef } from "react";
import { AgentConversationRewound } from "../../../bridge/commands";
import type { AgentSessionRef } from "../../agentSession";
import { samePrompt, subscribeHandedBack } from "../../conversation/takeBack";
import type { ConversationItem } from "../../conversation/types";

// The transcript can be a read behind the stop.
const WAIT_MS = 5000;

/** Claude stopped before it answered takes the prompt off its screen and back
 *  into its input, but its transcript keeps it until the next prompt: handed
 *  back from here, it leaves the chat too, as a rewind's prompt does. */
export function useHandedBack(
  terminalId: string | undefined,
  items: ConversationItem[],
  projectName: string,
  session: AgentSessionRef,
): void {
  const back = useRef<{ text: string; until: number } | null>(null);
  const latest = useRef({ items, projectName, session });
  latest.current = { items, projectName, session };

  const take = useRef(() => {
    const held = back.current;
    if (!held) return;
    if (Date.now() > held.until) {
      back.current = null;
      return;
    }
    const { items, projectName, session } = latest.current;
    const last = items.at(-1);
    if (last?.kind !== "prompt" || !samePrompt(last.text, held.text)) return;
    back.current = null;
    AgentConversationRewound(projectName, session.provider, session.sessionId, last.id).catch(() => {});
  }).current;

  useEffect(() => {
    if (!terminalId) return;
    return subscribeHandedBack(terminalId, (text) => {
      back.current = text === null ? null : { text, until: Date.now() + WAIT_MS };
      take();
    });
  }, [terminalId, take]);

  useEffect(take, [items, take]);
}
