import { isAgentSessionProvider, type AgentSessionProvider } from "./agentSession";
import type { TerminalTargetInfo } from "./store/terminalTargets";
import { readTodoTabRef, type Todo } from "./todos";

// The chat a to-do's agent worked in: its tab while one is open, else its
// session, picked up again in a new tab (todoChat.ts).

export interface TodoSession {
  provider: AgentSessionProvider;
  sessionId: string;
}

export const sessionKey = (chat: TodoSession) => `${chat.provider}/${chat.sessionId}`;

export function todoSession(todo: Todo): TodoSession | null {
  const at = todo.session.indexOf("/");
  const provider = todo.session.slice(0, at);
  const sessionId = todo.session.slice(at + 1);
  return at > 0 && sessionId && isAgentSessionProvider(provider) ? { provider, sessionId } : null;
}

// The open tab its agent is in: the one it ran in, or the one its chat was
// brought back in, as after a restart. `openTabs` and `targets` are those of the
// project it ran in, undefined when that isn't open in this window.
export function todoTabNow(
  todo: Todo,
  openTabs: Record<string, string> | undefined,
  targets: TerminalTargetInfo[] | undefined,
): { project: string; tab: string } | null {
  const ref = readTodoTabRef(todo.tab);
  if (!ref || !openTabs || ref.tab in openTabs) return ref;
  const session = todoSession(todo);
  const tab = session && targets?.find((t) => t.chat?.sessionId === session.sessionId);
  return tab ? { project: ref.project, tab: tab.id } : null;
}
