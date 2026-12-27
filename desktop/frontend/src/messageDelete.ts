import { errorText } from "./errorText";
import { toast } from "./notifications/toast";
import { promptPreview } from "./sendLater/preview";
import {
  deleteMessage,
  restoreMessage,
  type HistoryMessage,
  type HistoryScope,
} from "./store/messageHistory";

// Deleted here and not put back: its row is still listed for a moment, and a
// second click on it has nothing left to delete, or to undo.
const gone = new Set<string>();

/** Deletes a message, every send of it in `scope`, with Undo putting it back as
 *  it was, in its place. */
export async function deleteMessageWithUndo(
  { id, text, parts }: Pick<HistoryMessage, "id" | "text" | "parts">,
  scope: HistoryScope,
): Promise<void> {
  if (gone.has(id)) return;
  gone.add(id);
  const taken = await Promise.allSettled((parts ?? [{ id }]).map((part) => deleteMessage(part.id, scope)));
  const kept = taken.flatMap((part) => (part.status === "fulfilled" && part.value ? [part.value] : []));
  const putBack = () => Promise.all(kept.map((message) => restoreMessage(message)));
  const failed = taken.find((part) => part.status === "rejected");
  if (failed) {
    gone.delete(id);
    toast.error(`Couldn't delete the message: ${errorText(failed.reason)}`);
    await putBack().catch(() => {});
    return;
  }
  const undo = async () => {
    try {
      await putBack();
      gone.delete(id);
    } catch (e) {
      toast.error(`Couldn't put the message back: ${errorText(e)}`);
    }
  };
  toast("Message deleted", {
    // One card each: two messages may read the same.
    id: `message-deleted-${id}`,
    description: `“${promptPreview(text, 60)}”`,
    action: kept.length > 0 ? { label: "Undo", onClick: () => void undo() } : undefined,
  });
}
