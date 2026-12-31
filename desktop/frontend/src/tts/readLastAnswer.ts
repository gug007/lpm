import type { AgentSessionRef } from "../agentSession";
import { fetchLastAnswer } from "../lastAnswer";
import { useTTSStore, type ReadingOrigin } from "../store/tts";
import { markdownParts } from "./speechParts";

/** Reads the agent's newest answer aloud, as coming from the `origin` tab. */
export async function readLastAnswer(session: AgentSessionRef | null, origin: ReadingOrigin): Promise<void> {
  const text = await fetchLastAnswer(origin.projectName, session, "No reply to read yet");
  if (text !== null) await useTTSStore.getState().read(markdownParts(text), null, origin);
}
