import { FolderOpen, ShieldCheck } from "lucide-react";
import { RevealInFinder } from "../../../bridge/commands";
import type { DiskItem, DiskPlace } from "../../diskItems";
import { useDiskRoot } from "../../hooks/useDiskRoot";
import { revealLabel } from "../../machineWords";
import { toast } from "../../notifications/toast";
import { useDisk } from "../../store/disk";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuShell } from "../ui/ContextMenuShell";

/** What else to do with a row: see it, or keep lpm away from it for good. */
export function DiskItemMenu({
  item,
  place,
  anchor,
  onClose,
}: {
  item: DiskItem;
  place: DiskPlace;
  anchor: HTMLElement;
  onClose: () => void;
}) {
  const root = useDiskRoot(item);
  const keep = () => {
    onClose();
    useDisk
      .getState()
      .keep(place)
      .catch((err: unknown) => toast.error(`Couldn't save that: ${err instanceof Error ? err.message : String(err)}`));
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
      <ContextMenuItem
        label={item.project ? "Never clean this project" : "Never clean this"}
        icon={<ShieldCheck size={14} />}
        onClick={keep}
      />
    </ContextMenuShell>
  );
}
