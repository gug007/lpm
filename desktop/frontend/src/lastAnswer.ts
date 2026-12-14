import { AgentLastAnswer } from "../bridge/commands";
import type { AgentSessionRef } from "./agentSession";
import { toast } from "./notifications/toast";

/** The agent's newest answer, read from its own session transcript; null,
 *  after saying `none`, while it has none yet. */
export async function fetchLastAnswer(
  projectName: string,
  session: AgentSessionRef | null,
  none: string,
): Promise<string | null> {
  try {
    const text = session && (await AgentLastAnswer(projectName, session.provider, session.sessionId));
    if (text?.trim()) return text;
    toast.info(none);
  } catch (err) {
    toast.error(String(err));
  }
  return null;
}
