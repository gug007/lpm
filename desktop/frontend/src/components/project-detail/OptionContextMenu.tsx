import { RectangleHorizontal } from "lucide-react";
import { PencilIcon, TrashIcon } from "../icons";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuShell } from "../ui/ContextMenuShell";

interface OptionContextMenuProps {
  x: number;
  y: number;
  label: string;
  onEdit: () => void;
  // Takes it out of the menu, into a button of its own beside this one.
  onMakeButton: () => void;
  onDelete: () => void;
  onClose: () => void;
}

// The menu of one option in a button's menu. Each item names the option: the
// button's own menu is a right-click away and looks much the same.
export function OptionContextMenu({ x, y, label, onEdit, onMakeButton, onDelete, onClose }: OptionContextMenuProps) {
  const close = (run: () => void) => () => {
    run();
    onClose();
  };
  return (
    <ContextMenuShell x={x} y={y} onClose={onClose}>
      <ContextMenuItem label={`Edit “${label}”`} icon={<PencilIcon />} onClick={close(onEdit)} />
      <ContextMenuItem label="Make it a button" icon={<RectangleHorizontal size={14} />} onClick={close(onMakeButton)} />
      <ContextMenuItem destructive label={`Delete “${label}”`} icon={<TrashIcon />} onClick={close(onDelete)} />
    </ContextMenuShell>
  );
}
