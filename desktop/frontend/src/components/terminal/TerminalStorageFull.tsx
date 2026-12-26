import { useState } from "react";
import { useTerminalStorageFull } from "../../hooks/useTerminalStorageFull";
import { peerSlugOf } from "../../peer/markers";
import { useDisk } from "../../store/disk";
import { DiskSpaceModal } from "../disk/DiskSpaceModal";
import { StorageFullBar } from "./StorageFullBar";

// Under a terminal or a service whose command ran out of disk space, with the
// Disk space page of the computer it runs on a click away. The page opens over
// the terminal, so the command is there to run again after.
export function TerminalStorageFull({ id, visible }: { id: string; visible: boolean }) {
  const machine = peerSlugOf(id) ?? "";
  const [freeing, setFreeing] = useState(false);
  const { disk, couldGo, dismiss } = useTerminalStorageFull(id, machine, visible, freeing);

  const freeUp = () => {
    useDisk.getState().show(machine);
    setFreeing(true);
  };

  return (
    <>
      {disk && (
        <StorageFullBar machine={machine} disk={disk} couldGo={couldGo} onFreeUp={freeUp} onDismiss={dismiss} />
      )}
      {freeing && <DiskSpaceModal open onClose={() => setFreeing(false)} />}
    </>
  );
}
