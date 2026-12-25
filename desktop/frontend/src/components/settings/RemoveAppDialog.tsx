import { useState } from "react";
import { MACHINE } from "../../machineWords";
import { isMac } from "../../platform";
import { DELETE_DATA_GOES, DELETE_DATA_STAYS, removeAppConfirmText } from "../../removeAppCopy";
import { ConfirmDialog } from "../ui/ConfirmDialog";

// Removing lpm from this machine. Deleting its data too can't be undone, so that
// asks for a typed word. Mounted while open, so the box starts clear each time.
export function RemoveAppDialog({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: (removeData: boolean) => void;
}) {
  const [removeData, setRemoveData] = useState(false);
  return (
    <ConfirmDialog
      open
      title="Remove lpm"
      variant="destructive"
      confirmLabel={removeData ? "Remove and delete" : "Remove"}
      confirmText={removeData ? "lpm" : undefined}
      confirmIgnoresCase
      body={
        isMac ? (
          <>
            <p>
              The app, its command line tool, and its agent skills will be removed from {MACHINE.thisMachine}. Your
              project folders won't be touched.
            </p>
            <label className="mt-4 flex cursor-pointer items-start gap-2 text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={removeData}
                onChange={(e) => setRemoveData(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Also delete settings and project configurations
                <span className="block text-[11px] text-[var(--text-muted)]">{DELETE_DATA_GOES}</span>
              </span>
            </label>
            {removeData && <p className="mt-2 pl-[21px] text-[11px] text-[var(--text-muted)]">{DELETE_DATA_STAYS}</p>}
          </>
        ) : (
          <p>{removeAppConfirmText()}</p>
        )
      }
      onCancel={onCancel}
      onConfirm={() => onConfirm(removeData)}
    />
  );
}
