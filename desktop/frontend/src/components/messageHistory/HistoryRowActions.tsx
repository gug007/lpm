import { BookmarkPlus } from "lucide-react";
import type { HistoryMessage } from "../../store/messageHistory";
import { CheckIcon, CopyIcon, FolderIcon, SendIcon, StarIcon, TrashIcon } from "../icons";
import type { HistoryRowHandlers } from "./HistoryRow";
import { HistoryRowAction } from "./HistoryRowAction";

const QUIET = "text-[var(--text-muted)] hover:bg-[var(--bg-active)] hover:text-[var(--text-secondary)]";

interface HistoryRowActionsProps
  extends Pick<
    HistoryRowHandlers,
    "onSend" | "onCopy" | "onOpenFolderMenu" | "onSaveAsCommand" | "onToggleFavorite" | "onDelete"
  > {
  message: HistoryMessage;
  active: boolean;
  // It was copied a moment ago.
  copied: boolean;
}

export function HistoryRowActions({
  message,
  active,
  copied,
  onSend,
  onCopy,
  onOpenFolderMenu,
  onSaveAsCommand,
  onToggleFavorite,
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
      <HistoryRowAction
        title={copied ? "Copied" : "Copy prompt"}
        active={active}
        tone={copied ? "text-[var(--accent-green)]" : QUIET}
        onClick={() => onCopy(message)}
      >
        {copied ? <CheckIcon /> : <CopyIcon size={13} />}
      </HistoryRowAction>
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
        onClick={() => onToggleFavorite(message)}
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
