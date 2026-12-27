import { createPortal } from "react-dom";
import { PencilIcon, TrashIcon } from "../icons";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { ContextMenuShell } from "../ui/ContextMenuShell";

interface HistoryFolderMenuProps {
  x: number;
  y: number;
  onRename: () => void;
  onDelete: () => void;
  onClose: () => void;
}

// A prompt folder's menu, over the history panel, which stays open under it.
export function HistoryFolderMenu({ x, y, onRename, onDelete, onClose }: HistoryFolderMenuProps) {
  const close = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return createPortal(
    <div data-history-overlay data-history-menu className="relative z-[10000]">
      <ContextMenuShell x={x} y={y} minWidth={168} onClose={onClose}>
        <ContextMenuItem label="Rename" icon={<PencilIcon size={12} />} onClick={close(onRename)} />
        <ContextMenuSeparator />
        <ContextMenuItem destructive label="Delete folder…" icon={<TrashIcon size={12} />} onClick={close(onDelete)} />
      </ContextMenuShell>
    </div>,
    document.body,
  );
}
