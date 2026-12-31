import { AgentConversationClose, AgentConversationPoll, SupportFix } from "../../bridge/commands";
import { workingActivity } from "../conversation/activity";
import { derivePaneStatus, paneAgentStatus } from "../hooks/usePaneStatus";
import { useGlobalAgentStatus } from "../store/globalAgentStatus";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import { isLive, type LiveSupportChat, type SupportChat } from "./supportChatStore";

/** What ending a support chat would cut short or leave behind. */
export type SupportEnding =
  /** `doing`: "running npm test", when its chat says. */
  | { kind: "working"; doing?: string }
  | { kind: "asking" }
  | { kind: "unsent" };

// The question waits this long at most for what the agent is doing.
const DOING_MS = 600;
const SUBJECT_CHARS = 60;

async function doingNow({ session }: LiveSupportChat): Promise<string | undefined> {
  if (!session) return undefined;
  const watch = crypto.randomUUID();
  try {
    const frame = await AgentConversationPoll(watch, GLOBAL_TERMINALS_KEY, session.provider, session.sessionId);
    const activity = workingActivity(frame?.items ?? []);
    if (!activity) return undefined;
    const subject = activity.subject?.replace(/\s+/g, " ").trim() ?? "";
    const short = subject.length > SUBJECT_CHARS ? `${subject.slice(0, SUBJECT_CHARS).trimEnd()}…` : subject;
    return `${activity.verb.toLowerCase()} ${short}`.trim();
  } catch {
    return undefined;
  } finally {
    void AgentConversationClose(watch, GLOBAL_TERMINALS_KEY).catch(() => {});
  }
}

const after = (ms: number) => new Promise<undefined>((resolve) => window.setTimeout(() => resolve(undefined), ms));

// A fix that can't be told apart from none, such as one too big to read, counts:
// asking costs less than losing it.
async function hasUnsentFix(chat: LiveSupportChat): Promise<boolean> {
  if (chat.pull) return false;
  const fix: { patch: string } | null = await SupportFix(chat.id).catch(() => ({ patch: "?" }));
  return !!fix?.patch && fix.patch !== chat.sentPatch;
}

/** What ending `chat` now loses; null for one that's finished, or whose agent
 *  never started. */
export async function supportEnding(chat: SupportChat): Promise<SupportEnding | null> {
  if (!isLive(chat)) return null;
  const { entries, seen } = useGlobalAgentStatus.getState();
  const state = paneAgentStatus(derivePaneStatus(entries, Date.now(), seen), chat.terminalId)?.state;
  if (state === "needs-you") return { kind: "asking" };
  if (state === "working") return { kind: "working", doing: await Promise.race([doingNow(chat), after(DOING_MS)]) };
  return (await hasUnsentFix(chat)) ? { kind: "unsent" } : null;
}

/** What the question says is lost, for the agent called `agent`. */
export function supportEndingText(ending: SupportEnding, agent: string): string {
  switch (ending.kind) {
    case "working":
      return `${agent} is still working on it${ending.doing ? `: it is ${ending.doing}` : ""}. It stops, and the chat closes.`;
    case "asking":
      return `${agent} is waiting for your answer. It stops, and the chat closes.`;
    case "unsent":
      return `${agent} has a fix that hasn't been sent yet. The chat closes without sending it.`;
  }
}
