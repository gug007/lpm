import { FolderMinus, FolderOpen, ShieldCheck } from "lucide-react";
import { RevealInFinder } from "../../../bridge/commands";
import { isAddedFolder, itemTitle, keepPlace, type DiskItem } from "../../diskItems";
import { saving } from "../../diskSaving";
import { useDiskRoot } from "../../hooks/useDiskRoot";
import { revealLabel } from "../../machineWords";
import { useDisk } from "../../store/disk";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuShell } from "../ui/ContextMenuShell";

/** What else to do with a row: see it, or keep lpm away from it. */
export function DiskItemMenu({
  item,
  anchor,
  onClose,
}: {
  item: DiskItem;
  anchor: HTMLElement;
  onClose: () => void;
}) {
  const root = useDiskRoot(item);
  const place = keepPlace(item);
  const { keep, forgetFolder } = useDisk.getState();
  const save = (work: () => Promise<void>) => () => {
    onClose();
    void saving(work());
  };

  return (
    <ContextMenuShell anchor={anchor} trigger={anchor} align="end" minWidth={210} onClose={onClose}>
      {root && (
        <ContextMenuItem
          label={revealLabel()}
          icon={<FolderOpen size={14} />}
          onClick={() => {
            onClose();
            void RevealInFinder(root);
          }}
        />
      )}
      {place && (
        <ContextMenuItem
          label={item.project ? "Never clean this project" : "Never clean this"}
          icon={<ShieldCheck size={14} />}
          onClick={save(() => keep({ id: place, name: item.project ? item.name : itemTitle(item) }))}
        />
      )}
      {isAddedFolder(item.id) && (
        <ContextMenuItem
          label="Stop listing this folder"
          icon={<FolderMinus size={14} />}
          onClick={save(() => forgetFolder(item.id))}
        />
      )}
    </ContextMenuShell>
  );
}
