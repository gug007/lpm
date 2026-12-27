// What to find in a conversation once its chat opens: the words a search across
// the project's chats found it by, and the entry whose line was picked. Kept a
// minute, by session id.
const KEEP_MS = 60_000;

export interface FindIntent {
  query: string;
  item?: string;
}

const intents = new Map<string, FindIntent & { at: number }>();
const listeners = new Set<() => void>();

export function setFindIntent(sessionId: string, query: string, item?: string): void {
  intents.set(sessionId, { query, item, at: Date.now() });
  listeners.forEach((listener) => listener());
}

/** Tells a chat that's on screen already, in another pane. */
export function onFindIntent(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function takeFindIntent(sessionId: string | undefined): FindIntent | null {
  if (!sessionId) return null;
  const intent = intents.get(sessionId);
  intents.delete(sessionId);
  return intent && Date.now() - intent.at < KEEP_MS ? { query: intent.query, item: intent.item } : null;
}
