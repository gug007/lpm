import { startsTurn } from "./teammates";
import type { ConversationItem, ConversationPart } from "./types";

// The edit a turn the agent is still working on shows the diff of: its newest,
// so a wrong change can be caught as it lands. Finished turns stay one line each.
export function previewedEdit(items: readonly ConversationItem[]): string | undefined {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (startsTurn(item)) return undefined;
    if (item.kind === "tool" && item.what === "edit" && item.path && item.state !== "failed") return item.id;
  }
  return undefined;
}

// Where an edit's change is among its parts: its diff, or what a new file holds.
// -1 when it has neither.
export function changeAt(parts: readonly ConversationPart[]): number {
  const diff = parts.findIndex((part) => part.style === "diff");
  return diff === -1 ? parts.findIndex((part) => part.label === "Contents") : diff;
}
