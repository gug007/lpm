import { readLocalJson, writeLocalJson } from "../localJson";
import type { ConversationItem } from "./types";

// Where the reader got to in each agent tab's conversation, as lpm Link keeps
// it: a tab opened again marks what came in since with a "New" divider.
const KEY = "lpm.conversation.seen";
const KEPT = 200;

type Seen = [tab: string, entry: string][];

const asSeen = (stored: unknown): Seen | undefined =>
  Array.isArray(stored)
    ? stored.filter((pair): pair is [string, string] => Array.isArray(pair) && pair.length === 2)
    : undefined;

const load = () => readLocalJson(KEY, asSeen, []);

export function seenEntry(tab: string): string | undefined {
  return load().findLast(([id]) => id === tab)?.[1];
}

export function markSeen(tab: string, entry: string): void {
  const seen = load().filter(([id]) => id !== tab);
  seen.push([tab, entry]);
  writeLocalJson(KEY, seen.slice(-KEPT));
}

// The first entry that came in after `seen`, of those up to `newest`, the
// entries the view opened on.
export function firstNew(
  items: ConversationItem[],
  seen: string | undefined,
  newest: string | undefined,
): string | undefined {
  if (!seen || !newest) return undefined;
  const from = items.findIndex((item) => item.id === seen);
  const to = items.findIndex((item) => item.id === newest);
  return from !== -1 && from < to ? items[from + 1].id : undefined;
}
