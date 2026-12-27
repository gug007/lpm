import { AgentConversationClose, AgentConversationPoll } from "../../bridge/commands";
import type { AgentSessionRef } from "../agentSession";
import { failureOf } from "./notices";

// The agent writes what went wrong a moment after it reports that it stopped.
const READ_AT_MS = [0, 1000, 4000];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function readOnce(projectName: string, session: AgentSessionRef): Promise<string | null> {
  const watch = crypto.randomUUID();
  try {
    const { provider, sessionId, forkedFrom, agent } = session;
    const frame = await AgentConversationPoll(watch, projectName, provider, sessionId, forkedFrom, agent);
    return failureOf(frame?.items ?? [])?.text ?? null;
  } catch {
    return null;
  } finally {
    AgentConversationClose(watch, projectName).catch(() => {});
  }
}

/** What an agent's last turn failed with, read off its conversation; null when
 *  it doesn't say. `wanted` turns false once nobody needs the answer. */
export async function readFailure(
  projectName: string,
  session: AgentSessionRef,
  wanted: () => boolean,
): Promise<string | null> {
  let waited = 0;
  for (const at of READ_AT_MS) {
    if (at > waited) await wait(at - waited);
    waited = at;
    if (!wanted()) return null;
    const text = await readOnce(projectName, session);
    if (text) return text;
  }
  return null;
}
