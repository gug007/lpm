import { useState } from "react";
import { ConfirmDialog } from "../ui/ConfirmDialog";

// What importing a config replaces, before the file is chosen. Mounted while open,
// so the box starts clear each time.
export function ImportConfigDialog({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: (overwrite: boolean) => void;
}) {
  const [overwrite, setOverwrite] = useState(false);
  return (
    <ConfirmDialog
      open
      title="Import config"
      body={
        <>
          <p>
            Your settings, global config and AI writing instructions are always replaced by the ones in the file. Your
            current setup is backed up first.
          </p>
          <label className="mt-4 flex cursor-pointer items-start gap-2 text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={overwrite}
              onChange={(e) => setOverwrite(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              Overwrite existing projects and templates
              <span className="block text-[11px] text-[var(--text-muted)]">
                When off, projects and templates with the same name keep yours. When on, the file's scripts folder
                replaces yours too.
              </span>
            </span>
          </label>
        </>
      }
      confirmLabel="Choose file…"
      onCancel={onCancel}
      onConfirm={() => onConfirm(overwrite)}
    />
  );
}
