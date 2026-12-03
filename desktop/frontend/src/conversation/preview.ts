import type { ConversationItem } from "./types";

// The edit a turn the agent is still working on shows the diff of: its newest,
// so a wrong change can be caught as it lands. Finished turns stay one line each.
export function previewedEdit(items: readonly ConversationItem[]): string | undefined {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item.kind === "prompt") return undefined;
    if (item.kind === "tool" && item.what === "edit" && item.path && item.state !== "failed") return item.id;
  }
  return undefined;
}
