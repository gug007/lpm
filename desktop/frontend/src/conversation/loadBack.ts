import { findable, findNeedle } from "./findMatches";
import { plainText } from "./plainText";
import type { ConversationItem, ConversationPage } from "./types";

// What an entry's row says once find has opened its folds.
function wordsOf(item: ConversationItem): string[] {
  if (item.kind === "teammate") return item.messages.flatMap(({ summary, text }) => [summary ?? "", text ?? ""]);
  if (item.kind !== "tool") return [item.text];
  const { verb, subject, note, command, thinking, plan, todos, agent } = item;
  const line = [verb, subject, note].filter(Boolean).join(" ");
  return [line, command, thinking, plan, agent?.report, ...(todos ?? []).map((todo) => todo.text)].filter(
    (text) => text !== undefined,
  );
}

/** What the host says of an entry the conversation doesn't hold (agent_conversation_feed.rs). */
export const NOT_THERE = "This isn't in the conversation any more.";

/** Whether going back to an entry got there, found it gone, or couldn't be read. */
export type LoadedBack = "there" | "gone" | "failed";

/** An entry find would find `words` in, whether as they're written or as they read. */
export function saysWords(words: string): (item: ConversationItem) => boolean {
  const needle = findNeedle(words);
  return (item) =>
    wordsOf(item).some((text) => findable(text).includes(needle) || findable(plainText(text)).includes(needle));
}

// Every entry from `first` back to the `sought` one as one page. The host answers with as
// many as fit at once, so one far back takes a few: put together before the list
// has them, so a long conversation is drawn again once. Null once `wanted` says
// nobody waits for them any more.
export async function loadBackTo(
  sought: (item: ConversationItem) => boolean,
  first: string,
  load: (before: string) => Promise<ConversationPage>,
  wanted: () => boolean = () => true,
): Promise<(ConversationPage & { hit?: string }) | null> {
  const pages: ConversationPage[] = [];
  let before = first;
  for (;;) {
    const page = await load(before);
    if (!wanted()) return null;
    pages.unshift(page);
    const start = page.items[0]?.id;
    const hit = page.items.findLast(sought)?.id;
    if (!page.more || start === undefined || hit !== undefined) {
      return { ok: true, items: pages.flatMap((page) => page.items), more: page.more, hit };
    }
    before = start;
  }
}
