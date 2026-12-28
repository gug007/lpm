import { COMMAND_RE } from "./promptPieces";
import type { ConversationItem, PromptItem } from "./types";

export interface RewindChoice {
  item: PromptItem;
  /** Files the agent changed since. */
  changed: number;
}

// Claude lists what was typed to it, shell lines included, but not its own
// commands.
export const rewindsTo = (text: string): boolean => text.trim() !== "" && !COMMAND_RE.test(text.trim());

/** The file a finished edit changed. */
export const editedPath = (item: ConversationItem): string | undefined =>
  item.kind === "tool" && item.what === "edit" && item.state === "done" ? item.path : undefined;

/** The files that `items` edited, each once. */
export const editedPaths = (items: ConversationItem[]): string[] => [
  ...new Set(items.flatMap((item) => editedPath(item) || [])),
];

/** The prompts Claude's /rewind can go back to before, newest first. */
export function rewindChoices(items: ConversationItem[]): RewindChoice[] {
  const changed = new Set<string>();
  const choices: RewindChoice[] = [];
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    const path = editedPath(item);
    if (path) changed.add(path);
    if (item.kind === "prompt" && rewindsTo(item.text)) choices.push({ item, changed: changed.size });
  }
  return choices;
}
