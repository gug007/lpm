import { AgentConversationDetail } from "../../../bridge/commands";
import type { AgentSessionRef } from "../../agentSession";
import type { ConversationPart } from "../../conversation/types";

/** All of a step's parts, uncut. */
export async function wholeStep(projectName: string, session: AgentSessionRef, id: string): Promise<ConversationPart[]> {
  const detail = await AgentConversationDetail(projectName, session.provider, session.sessionId, id, session.agent, true);
  if (!detail.ok) throw new Error("Couldn't read the step");
  return detail.parts;
}
