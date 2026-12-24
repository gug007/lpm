import type { ConversationItem, ConversationPage } from "./types";

/** The entry a search across the chats found `words` in. */
export function saysWords(words: string): (item: ConversationItem) => boolean {
  const sought = words.toLowerCase();
  return (item) => (item.kind === "prompt" || item.kind === "text") && item.text.toLowerCase().includes(sought);
}

// Every entry from `first` back to the `sought` one as one page. The host answers with as
// many as fit at once, so one far back takes a few: put together before the list
// has them, so a long conversation is drawn again once.
export async function loadBackTo(
  sought: (item: ConversationItem) => boolean,
  first: string,
  load: (before: string) => Promise<ConversationPage>,
): Promise<ConversationPage> {
  const pages: ConversationPage[] = [];
  let before = first;
  for (;;) {
    const page = await load(before);
    pages.unshift(page);
    const start = page.items[0]?.id;
    if (!page.more || start === undefined || page.items.some(sought)) break;
    before = start;
  }
  return { ok: true, items: pages.flatMap((page) => page.items), more: pages[0].more };
}
