import type { ConversationItem } from "./types";

export interface KeptEntries {
  from: string;
  before: string;
  marks: string[];
}

/**
 * What the view holds from before `before`, the entry its watch's list starts at:
 * entries scrolled back to, or from before the watch started over. Told of them,
 * the host sends the ones that changed since and keeps them current
 * (agent_conversation_kept.rs). Nothing from a host that marks no entries.
 */
export function keptBefore(items: ConversationItem[], before: string | undefined): KeptEntries | undefined {
  const end = items.findIndex((item) => item.id === before);
  if (before === undefined || end <= 0) return undefined;
  const marks = items.slice(0, end).flatMap((item) => item.v ?? []);
  return marks.length > 0 ? { from: items[0].id, before, marks } : undefined;
}
