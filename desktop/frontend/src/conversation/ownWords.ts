import type { LucideIcon } from "lucide-react";
import type { PromptItem } from "./types";

/** What a person wrote of a prompt lpm sent with more around it (a support
 *  report): the chat shows their words, and the whole prompt on asking. */
export interface OwnWords {
  text: string;
  attached: { id: string; icon: LucideIcon; label: string; path: string }[];
  /** What else went with it: "Sent with your version…". */
  sentWith: string;
  /** Whether that prompt is the one written `text`, which may be only its start. */
  isIn: (text: string) => boolean;
}

/** `item` in the person's own words, where it's the prompt they're in. */
export function inOwnWords(item: PromptItem, own: OwnWords | undefined): PromptItem {
  return own?.isIn(item.text) ? { ...item, text: own.text, cut: undefined } : item;
}
