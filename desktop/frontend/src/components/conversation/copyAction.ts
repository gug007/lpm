import { Copy } from "lucide-react";
import { writeClipboard } from "../../copyToClipboard";
import type { EntryAction } from "./ConversationEntryActions";

// An entry's Copy button: it turns into a check (or a cross) for a moment
// instead of raising a toast.
export function copyAction(text: () => string): EntryAction {
  return {
    label: "Copy",
    icon: Copy,
    onClick: () => writeClipboard(text()),
    confirm: { done: "Copied", failed: "Couldn't copy" },
  };
}
