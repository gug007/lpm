import type { notes } from "../../../bridge/models";
import { ConfirmDialog } from "../ui/ConfirmDialog";

interface DeleteChatDialogProps {
  chat: notes.Chat | null;
  onCancel: () => void;
  onDelete: (id: string) => void;
}

export function DeleteChatDialog({ chat, onCancel, onDelete }: DeleteChatDialogProps) {
  return (
    <ConfirmDialog
      open={chat !== null}
      title="Delete chat?"
      body={
        <>
          This will permanently delete{" "}
          <span className="font-medium text-[var(--text-primary)]">{chat?.title}</span> and every message inside it.
        </>
      }
      confirmLabel="Delete"
      variant="destructive"
      onCancel={onCancel}
      onConfirm={() => {
        if (chat) onDelete(chat.id);
        onCancel();
      }}
    />
  );
}
