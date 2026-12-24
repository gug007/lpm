import { Copy } from "lucide-react";
import { writeClipboard } from "../../copyToClipboard";
import type { EntryAction } from "./ConversationEntryActions";

// An entry's Copy button: it turns into a check (or a cross) for a moment
// instead of raising a toast. No text to be had is one that couldn't be copied.
export function copyAction(text: () => string | Promise<string | null>): EntryAction {
  return {
    label: "Copy",
    icon: Copy,
    onClick: () => {
      const words = text();
      if (typeof words === "string") return writeClipboard(words);
      return words.then((read) => read !== null && writeClipboard(read));
    },
    confirm: { done: "Copied", failed: "Couldn't copy" },
  };
}
