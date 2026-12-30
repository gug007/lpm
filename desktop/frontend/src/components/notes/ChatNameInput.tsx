import type { notes } from "../../../bridge/models";
import { RenameInput } from "../RenameInput";

interface ChatNameInputProps {
  chat: notes.Chat;
  onRename: (id: string, title: string) => void;
  // `typed`: ended with a key, so the cursor is free to go on.
  onDone: (typed: boolean) => void;
}

/** A chat's name while it's being typed, in its own row. */
export function ChatNameInput({ chat, onRename, onDone }: ChatNameInputProps) {
  return (
    <RenameInput
      initialValue={chat.title}
      onCommit={(value, entered) => {
        const title = value.trim();
        if (title && title !== chat.title) onRename(chat.id, title);
        onDone(entered);
      }}
      onCancel={() => onDone(true)}
    />
  );
}
