import { previewLabel } from "./components/composerTabLabel";
import { toast } from "./notifications/toast";
import { promptPreview } from "./sendLater/preview";
import type { ComposerInputTab } from "./store/composerDrafts";
import { restoreTab } from "./store/composerTabEvents";
import { todoFreeFor } from "./todoTab";

/** Says a prompt was closed, with Undo putting it back in its place with all it
 *  held. An empty one closes without a word. */
export function announceClosedPrompt(terminalId: string, historyKey: string, tab: ComposerInputTab, index: number): void {
  const label = previewLabel(tab.text, tab.imagePaths);
  if (!label) return;
  toast("Prompt closed", {
    description: `“${promptPreview(label, 60)}”`,
    action: {
      label: "Undo",
      onClick: () => {
        const todoId = todoFreeFor(tab.todoId, terminalId) ? tab.todoId : undefined;
        restoreTab(terminalId, historyKey, { ...tab, todoId }, index);
      },
    },
  });
}
