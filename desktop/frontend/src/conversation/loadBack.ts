import type { ConversationPage } from "./types";

// Every entry from `first` back to `id` as one page. The host answers with as
// many as fit at once, so one far back takes a few: put together before the list
// has them, so a long conversation is drawn again once.
export async function loadBackTo(
  id: string,
  first: string,
  load: (before: string) => Promise<ConversationPage>,
): Promise<ConversationPage> {
  const pages: ConversationPage[] = [];
  let before = first;
  for (;;) {
    const page = await load(before);
    pages.unshift(page);
    const start = page.items[0]?.id;
    if (!page.more || start === undefined || page.items.some((item) => item.id === id)) break;
    before = start;
  }
  return { ok: true, items: pages.flatMap((page) => page.items), more: pages[0].more };
}
