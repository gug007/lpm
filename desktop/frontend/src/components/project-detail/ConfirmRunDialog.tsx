import { ConfirmDialog } from "../ui/ConfirmDialog";

interface ConfirmRunDialogProps {
  // The action waiting for a yes; null while none is.
  label: string | null;
  // What it will run, with the answers filled in.
  command: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmRunDialog({ label, command, onCancel, onConfirm }: ConfirmRunDialogProps) {
  return (
    <ConfirmDialog
      open={label !== null}
      widthClassName="w-96"
      body={
        <>
          Run <span className="font-medium text-[var(--text-primary)]">{label}</span>?
          {command && (
            <code className="mt-3 block max-h-28 overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] px-3 py-2 font-mono text-[12px] leading-relaxed text-[var(--text-primary)]">
              {command}
            </code>
          )}
        </>
      }
      confirmLabel="Run"
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
