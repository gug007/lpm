import { BookmarkPlus } from "lucide-react";
import { toggleFavorite, type HistoryMessage } from "../../store/messageHistory";
import { FolderIcon, SendIcon, StarIcon, TrashIcon } from "../icons";
import { HistoryRowAction } from "./HistoryRowAction";

const QUIET = "text-[var(--text-muted)] hover:bg-[var(--bg-active)] hover:text-[var(--text-secondary)]";

interface HistoryRowActionsProps {
  message: HistoryMessage;
  active: boolean;
  onSend?: (message: HistoryMessage) => void;
  onOpenFolderMenu: (message: HistoryMessage, anchor: DOMRect) => void;
  onSaveAsCommand: (text: string) => void;
  onDelete: (message: HistoryMessage) => void;
}

export function HistoryRowActions({
  message,
  active,
  onSend,
  onOpenFolderMenu,
  onSaveAsCommand,
  onDelete,
}: HistoryRowActionsProps) {
  return (
    <div className="flex h-full items-center gap-0.5 rounded-r-lg bg-[var(--bg-hover)] pr-2">
      {onSend && (
        <HistoryRowAction
          title="Send to terminal"
          active={active}
          tone="text-[var(--text-muted)] hover:bg-[var(--accent-blue)]/15 hover:text-[var(--accent-blue)] [&>svg]:h-3.5 [&>svg]:w-3.5"
          onClick={() => onSend(message)}
        >
          <SendIcon />
        </HistoryRowAction>
      )}
      {/* Folders are each computer's own. */}
      {!message.machine && (
        <HistoryRowAction
          title="Move to folder"
          active={active}
          tone={message.folderId ? "text-[var(--accent-blue)] hover:bg-[var(--accent-blue)]/15" : QUIET}
          onClick={(e) => onOpenFolderMenu(message, e.currentTarget.getBoundingClientRect())}
        >
          <FolderIcon />
        </HistoryRowAction>
      )}
      <HistoryRowAction
        title="Save as skill"
        active={active}
        tone="text-[var(--text-muted)] hover:bg-[var(--bg-active)] hover:text-[var(--accent-cyan)]"
        onClick={() => onSaveAsCommand(message.text)}
      >
        <BookmarkPlus size={13} />
      </HistoryRowAction>
      <HistoryRowAction
        title={message.favorite ? "Remove favorite" : "Mark as favorite"}
        active={active}
        pressed={message.favorite}
        tone={message.favorite ? "text-amber-400 hover:bg-amber-400/15" : QUIET}
        onClick={() => toggleFavorite(message.id)}
      >
        <StarIcon filled={message.favorite} size={13} />
      </HistoryRowAction>
      <HistoryRowAction
        title="Delete message"
        active={active}
        tone="text-[var(--text-muted)] hover:bg-[var(--accent-red)]/10 hover:text-[var(--accent-red)]"
        onClick={() => onDelete(message)}
      >
        <TrashIcon size={13} />
      </HistoryRowAction>
    </div>
  );
}
