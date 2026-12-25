import { toast } from "./notifications/toast";
import { promptPreview } from "./sendLater/preview";
import { deleteMessage, restoreMessage, type HistoryMessage, type KeptMessage } from "./store/messageHistory";

// Deleted here and not put back: its row is still listed for a moment, and a
// second click on it has nothing left to delete, or to undo.
const gone = new Set<string>();

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Deletes a message, with Undo putting it back as it was, in its place. */
export async function deleteMessageWithUndo({ id, text }: Pick<HistoryMessage, "id" | "text">): Promise<void> {
  if (gone.has(id)) return;
  gone.add(id);
  let kept: KeptMessage | null;
  try {
    kept = await deleteMessage(id);
  } catch (e) {
    gone.delete(id);
    toast.error(`Couldn't delete the message: ${errorText(e)}`);
    return;
  }
  const message = kept;
  const undo = async () => {
    if (!message) return;
    try {
      await restoreMessage(message);
      gone.delete(id);
    } catch (e) {
      toast.error(`Couldn't put the message back: ${errorText(e)}`);
    }
  };
  toast("Message deleted", {
    // One card each: two messages may read the same.
    id: `message-deleted-${id}`,
    description: `“${promptPreview(text, 60)}”`,
    action: message ? { label: "Undo", onClick: () => void undo() } : undefined,
  });
}
