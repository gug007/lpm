// What to find in a conversation once its chat opens: the words a search across
// the project's chats found it by. Kept a minute, by session id.
const KEEP_MS = 60_000;
const intents = new Map<string, { query: string; at: number }>();

export function setFindIntent(sessionId: string, query: string): void {
  intents.set(sessionId, { query, at: Date.now() });
}

export function takeFindIntent(sessionId: string | undefined): string | null {
  if (!sessionId) return null;
  const intent = intents.get(sessionId);
  intents.delete(sessionId);
  return intent && Date.now() - intent.at < KEEP_MS ? intent.query : null;
}
