import { Pin } from "lucide-react";
import { toast } from "./notifications/toast";
import { terminalDisplayLabel, type TerminalInstance } from "./paneTree";

/** Says why ⌘W left a pinned tab be, with the way to close it anyway. One note
 *  at a time: pressing again only keeps it up. */
export function notePinnedTab(tab: TerminalInstance, unpinAndClose: (id: string) => void): void {
  toast.info(`${terminalDisplayLabel(tab)} is pinned, so it stays open`, {
    id: "pinned-tab",
    icon: Pin,
    action: { label: "Unpin and close", onClick: () => unpinAndClose(tab.id) },
    actionBelow: true,
  });
}
