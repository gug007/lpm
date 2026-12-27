import type { ReactNode } from "react";
import type { SplitDirection } from "../../paneTree";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSubmenu } from "../ui/ContextMenuSubmenu";
import { LayoutsIcon } from "./icons";
import { LayoutMenuItems, type PaneLayoutsProps } from "./LayoutMenuItems";
import type { LayoutNaming } from "./LayoutNameModal";

interface PaneFoldedItemsProps {
  splits: readonly { direction: SplitDirection; label: string; icon: ReactNode; chord: string }[];
  layouts: PaneLayoutsProps;
  onSplit: (direction: SplitDirection) => void;
  onName: (naming: LayoutNaming) => void;
  onClose: () => void;
}

// The pane menu's first rows while the header has no room for their buttons.
export function PaneFoldedItems({ splits, layouts, onSplit, onName, onClose }: PaneFoldedItemsProps) {
  return (
    <>
      {splits.map(({ direction, label, icon, chord }) => (
        <ContextMenuItem
          key={direction}
          label={label}
          icon={icon}
          shortcut={chord}
          onClick={() => {
            onClose();
            onSplit(direction);
          }}
        />
      ))}
      <ContextMenuSubmenu label="Layouts" icon={<LayoutsIcon />}>
        <LayoutMenuItems {...layouts} onClose={onClose} onName={onName} />
      </ContextMenuSubmenu>
    </>
  );
}
