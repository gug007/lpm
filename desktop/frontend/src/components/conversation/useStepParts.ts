import { useCallback, useEffect, useState } from "react";
import { AgentConversationDetail } from "../../../bridge/commands";
import type { AgentSessionRef } from "../../agentSession";
import { Kept } from "../../conversation/kept";
import type { ConversationPart as Part, ToolItem } from "../../conversation/types";
import { useConversationScope } from "./conversationScope";
import { wholeStep } from "./wholeStep";

// What a step was given and returned, read once per state it reaches: a call
// still running is read again when it ends, as a subagent's is once it reports.
const read = new Kept<Part[]>(200);
// The ones loaded whole. They can be long, so few are kept.
const loaded = new Kept<Part[]>(8);
const known = (key: string) => loaded.get(key) ?? read.get(key);

// The way to all of a part that was cut.
export interface PartRest {
  /** All it says, for copying. */
  read: () => Promise<string>;
  /** Shows the step's parts whole. */
  show: () => Promise<void>;
}

// A step that opens by itself is read once it's been drawn this long, so a fast
// scroll doesn't read the transcript for each one it passes.
const CALM_MS = 120;

type Step = Pick<ToolItem, "id" | "state" | "agent">;

const keyOf = (session: AgentSessionRef, item: Step) =>
  `${session.sessionId}\u0000${item.id}\u0000${item.state}\u0000${!!item.agent?.report}`;

/** What a step was given and returned, as far as it's shown before it's asked for whole. */
export async function stepParts(projectName: string, session: AgentSessionRef, item: Step): Promise<Part[]> {
  const key = keyOf(session, item);
  const held = known(key);
  if (held) return held;
  const detail = await AgentConversationDetail(projectName, session.provider, session.sessionId, item.id, session.agent);
  const found = detail.ok ? detail.parts : [];
  read.set(key, found);
  return found;
}

export function useStepParts(
  item: Step | undefined,
  calm = false,
): { parts: Part[] | null; error: string | null; rest: (index: number) => PartRest } {
  const { projectName, session } = useConversationScope();
  const key = item ? keyOf(session, item) : "";
  // The parts held, with the step they're of: a step that moves on keeps
  // showing what it had until what it has now is read, rather than "Loading…".
  const [held, setHeld] = useState<{ id: string; parts: Part[] } | null>(() => {
    const parts = known(key);
    return item && parts ? { id: item.id, parts } : null;
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    const id = item.id;
    const parts = known(key);
    if (parts) {
      setHeld({ id, parts });
      return;
    }
    let alive = true;
    setError(null);
    const ask = () =>
      stepParts(projectName, session, item)
        .then((found) => alive && setHeld({ id, parts: found }))
        .catch((err) => alive && setError(String(err)));
    const timer = calm ? setTimeout(ask, CALM_MS) : undefined;
    if (!calm) void ask();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [key, projectName, session.provider, session.sessionId, session.agent, item?.id, calm]);

  const id = item?.id;
  const { provider, sessionId, agent } = session;
  const readWhole = useCallback(async () => {
    if (!id) return [];
    return wholeStep(projectName, { provider, sessionId, agent }, id);
  }, [id, projectName, provider, sessionId, agent]);
  const rest = useCallback(
    (index: number): PartRest => ({
      read: async () => {
        const part = (await readWhole())[index];
        if (!part) throw new Error("Couldn't read the step");
        return part.text;
      },
      show: async () => {
        const parts = await readWhole();
        loaded.set(key, parts);
        if (id) setHeld({ id, parts });
      },
    }),
    [readWhole, key, id],
  );

  return { parts: held && held.id === id ? held.parts : null, error, rest };
}
