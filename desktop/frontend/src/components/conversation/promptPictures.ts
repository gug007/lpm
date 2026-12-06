import { AgentConversationImage } from "../../../bridge/commands";
import type { AgentSessionRef } from "../../agentSession";
import { Kept } from "../../conversation/kept";

// Data URLs are large, so only a few are kept.
const seen = new Kept<string>(12);

const pictureKey = (session: AgentSessionRef, item: string, index: number) =>
  `${session.sessionId}\u0000${item}\u0000${index}`;

/** Picture `index` of prompt `item` as a data URL, when it was read already. */
export function seenPicture(session: AgentSessionRef, item: string, index: number): string | undefined {
  return seen.get(pictureKey(session, item, index));
}

/** Picture `index` of prompt `item`, read from the transcript, as a data URL. */
export async function readPicture(
  projectName: string,
  session: AgentSessionRef,
  item: string,
  index: number,
): Promise<string> {
  const key = pictureKey(session, item, index);
  const had = seen.get(key);
  if (had) return had;
  const picture = await AgentConversationImage(projectName, session.provider, session.sessionId, item, index, session.agent);
  const url = `data:${picture.mime};base64,${picture.data}`;
  seen.set(key, url);
  return url;
}
