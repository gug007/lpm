import { useEffect, useState } from "react";
import { AgentConversationDetail } from "../../../bridge/commands";
import { Kept } from "../../conversation/kept";
import type { ConversationPart as Part, ToolItem } from "../../conversation/types";
import { useConversationScope } from "./conversationScope";

// What a step was given and returned, read once per state it reaches: a call
// still running is read again when it ends, as a subagent's is once it reports.
const read = new Kept<Part[]>(200);

// A step that opens by itself is read once it's been drawn this long, so a fast
// scroll doesn't read the transcript for each one it passes.
const CALM_MS = 120;

export function useStepParts(
  item: Pick<ToolItem, "id" | "state" | "agent"> | undefined,
  calm = false,
): { parts: Part[] | null; error: string | null } {
  const { projectName, session } = useConversationScope();
  const key = item ? `${session.sessionId}\u0000${item.id}\u0000${item.state}\u0000${!!item.agent?.report}` : "";
  // The parts held, with the step they're of: a step that moves on keeps
  // showing what it had until what it has now is read, rather than "Loading…".
  const [held, setHeld] = useState<{ id: string; parts: Part[] } | null>(() => {
    const known = read.get(key);
    return item && known ? { id: item.id, parts: known } : null;
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    const id = item.id;
    const known = read.get(key);
    if (known) {
      setHeld({ id, parts: known });
      return;
    }
    let alive = true;
    setError(null);
    const ask = () =>
      AgentConversationDetail(projectName, session.provider, session.sessionId, id, session.agent)
        .then((detail) => {
          if (!alive) return;
          const found = detail.ok ? detail.parts : [];
          read.set(key, found);
          setHeld({ id, parts: found });
        })
        .catch((err) => alive && setError(String(err)));
    const timer = calm ? setTimeout(ask, CALM_MS) : undefined;
    if (!calm) void ask();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [key, projectName, session.provider, session.sessionId, session.agent, item?.id, calm]);

  return { parts: held && held.id === item?.id ? held.parts : null, error };
}
