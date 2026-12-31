import { useState } from "react";
import { couldGoBytes } from "../../diskCouldGo";
import { useCleanHere } from "../../hooks/useCleanHere";
import { useTerminalStorageFull } from "../../hooks/useTerminalStorageFull";
import { MACHINE } from "../../machineWords";
import { peerSlugOf } from "../../peer/markers";
import { peerAlias, usePeerState } from "../../peer/usePeerState";
import { useDisk } from "../../store/disk";
import { useTerminalStorageFull as useHeard } from "../../store/terminalStorageFull";
import { DiskConfirmDialog } from "../disk/DiskConfirmDialog";
import { DiskSpaceModal } from "../disk/DiskSpaceModal";
import { StorageCleaningBar } from "./StorageCleaningBar";
import { StorageFullBar } from "./StorageFullBar";

// Under a terminal or a service whose command ran out of disk space: cleans what
// comes back by itself right there, or opens the Disk space page of the computer
// it runs on over the terminal, so the command is there to run again after.
export function TerminalStorageFull({ id, visible }: { id: string; visible: boolean }) {
  const machine = peerSlugOf(id) ?? "";
  const { state } = usePeerState();
  const heard = useHeard((s) => !!s.heard[id]);
  const [choosing, setChoosing] = useState(false);
  const [asking, setAsking] = useState(false);
  const { run, disk: diskAfter, isBusyElsewhere, clean } = useCleanHere(machine, heard && visible);
  const { disk, couldGo, dismiss } = useTerminalStorageFull(id, machine, visible, choosing || asking || !!run);
  const where = machine ? peerAlias(state.peers, machine) : MACHINE.thisMachine;

  const choose = () => {
    useDisk.getState().show(machine);
    setChoosing(true);
  };

  return (
    <>
      {run && !choosing ? (
        <StorageCleaningBar
          where={where}
          run={run}
          disk={diskAfter}
          onStop={() => useDisk.getState().stop()}
          onSee={choose}
          onDismiss={() => {
            useDisk.getState().finish();
            dismiss();
          }}
        />
      ) : (
        disk && (
          <StorageFullBar
            where={where}
            disk={disk}
            couldGo={couldGo && couldGoBytes(couldGo)}
            onFree={isBusyElsewhere ? undefined : () => setAsking(true)}
            onChoose={choose}
            onDismiss={dismiss}
          />
        )
      )}
      {couldGo && (
        <DiskConfirmDialog
          open={asking}
          groups={couldGo}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            clean(couldGo);
          }}
        />
      )}
      {choosing && <DiskSpaceModal open onClose={() => setChoosing(false)} />}
    </>
  );
}
