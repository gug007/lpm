import { MACHINE } from "../../machineWords";
import type { PeerNoun } from "../../peer/platform";
import { ConfirmDialog } from "../ui/ConfirmDialog";

interface DisconnectPeerDialogProps {
  open: boolean;
  name: string;
  noun: PeerNoun;
  // It is paired the other way too, which this leaves alone.
  keepsAccess?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

// Asked before a paired computer or server is let go, wherever that starts.
export function DisconnectPeerDialog({
  open,
  name,
  noun,
  keepsAccess = false,
  onCancel,
  onConfirm,
}: DisconnectPeerDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      title={`Disconnect ${noun}`}
      variant="destructive"
      confirmLabel="Disconnect"
      body={
        <>
          Disconnect from <span className="font-medium text-[var(--text-primary)]">{name}</span>? Its projects will no
          longer appear here, and {MACHINE.thisMachine} is removed there too. Anything running on it keeps running.
          {keepsAccess && ` It can still open ${MACHINE.thisMachine} until you remove its access.`}
        </>
      }
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
