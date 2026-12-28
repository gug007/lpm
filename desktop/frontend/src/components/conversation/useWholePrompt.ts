import { useCallback, useEffect, useState } from "react";
import { AgentConversationDetail } from "../../../bridge/commands";
import type { AgentSessionRef } from "../../agentSession";
import { Kept } from "../../conversation/kept";
import type { PromptItem } from "../../conversation/types";
import { toast } from "../../notifications/toast";
import { useConversationScope } from "./conversationScope";

const read = new Kept<string>(20);
const keyOf = (session: AgentSessionRef, item: PromptItem) => `${session.sessionId}\u0000${item.id}`;

/** All a prompt says: the list carries only the start of a long one. */
export async function wholePrompt(projectName: string, session: AgentSessionRef, item: PromptItem): Promise<string> {
  if (!item.cut) return item.text;
  const key = keyOf(session, item);
  const known = read.get(key);
  if (known !== undefined) return known;
  const detail = await AgentConversationDetail(projectName, session.provider, session.sessionId, item.id, session.agent);
  const text = detail.ok ? detail.parts[0]?.text : undefined;
  if (!text) throw new Error("Couldn't read the whole prompt");
  read.set(key, text);
  return text;
}

export interface WholePrompt {
  /** Null until the rest of a long one has been read. */
  text: string | null;
  /** Says so when it couldn't be read, unless `quiet`: nobody asked for it. */
  load: (quiet?: boolean) => Promise<string | null>;
  /** Hands it on: at once when it's here, else once it's been read. */
  use: (go: (text: string) => void) => void;
}

export function useWholePrompt(item: PromptItem): WholePrompt {
  const { projectName, session, onReadIn } = useConversationScope();
  const [loaded, setLoaded] = useState<string | null>(null);
  useEffect(() => {
    if (loaded !== null) onReadIn?.();
  }, [loaded, onReadIn]);
  const load = useCallback(async (quiet?: boolean) => {
    try {
      const text = await wholePrompt(projectName, session, item);
      setLoaded(text);
      return text;
    } catch {
      if (!quiet) toast.error("Couldn't read the whole prompt", { description: "Try again in a moment." });
      return null;
    }
  }, [projectName, session, item]);
  const text = item.cut ? (loaded ?? read.get(keyOf(session, item)) ?? null) : item.text;
  const use = (go: (text: string) => void) => {
    if (text !== null) go(text);
    else void load().then((words) => words !== null && go(words));
  };
  return { text, load, use };
}
