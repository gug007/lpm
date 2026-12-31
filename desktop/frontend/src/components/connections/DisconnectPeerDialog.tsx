import { useEffect, useState } from "react";
import { MACHINE } from "../../machineWords";
import type { PeerNoun } from "../../peer/platform";
import { CheckboxInput } from "../settings/CheckboxInput";
import { ConfirmDialog } from "../ui/ConfirmDialog";

interface DisconnectPeerDialogProps {
  open: boolean;
  name: string;
  noun: PeerNoun;
  // It opens this one too, which stops only when asked to.
  opensThis?: boolean;
  onCancel: () => void;
  onConfirm: (bothWays: boolean) => void;
}

// Asked before a paired computer or server is let go, wherever that starts.
export function DisconnectPeerDialog({
  open,
  name,
  noun,
  opensThis = false,
  onCancel,
  onConfirm,
}: DisconnectPeerDialogProps) {
  const [both, setBoth] = useState(false);
  useEffect(() => setBoth(false), [open]);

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
          {opensThis && (
            <label className="mt-3.5 flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
              <CheckboxInput checked={both} onChange={setBoth} />
              Also stop it opening {MACHINE.thisMachine}
            </label>
          )}
        </>
      }
      onCancel={onCancel}
      onConfirm={() => onConfirm(opensThis && both)}
    />
  );
}
