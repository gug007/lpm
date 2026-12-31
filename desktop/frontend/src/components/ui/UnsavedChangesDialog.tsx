import { ConfirmDialog } from "./ConfirmDialog";

interface UnsavedChangesDialogProps {
  open: boolean;
  // What the edit is of, as its list shows it, or null for one never saved.
  name: string | null;
  // What a new one is called in the title: "skill", "server".
  noun: string;
  // Why it can't be saved yet, which leaves Save out.
  blocked: string | null;
  onCancel: () => void;
  onDiscard: () => void;
  onSave: () => void;
}

// What leaving an edit that isn't saved asks: keep it, let it go, or stay.
export function UnsavedChangesDialog({ open, name, noun, blocked, onCancel, onDiscard, onSave }: UnsavedChangesDialogProps) {
  const what = name ? `your changes to ${name}` : `the new ${noun}`;
  if (blocked) {
    return (
      <ConfirmDialog
        open={open}
        title={`Discard ${what}?`}
        body={`${name ? "They" : "It"} can't be saved yet. ${blocked}`}
        confirmLabel="Discard"
        variant="destructive"
        widthClassName="w-[400px]"
        onCancel={onCancel}
        onConfirm={onDiscard}
      />
    );
  }
  return (
    <ConfirmDialog
      open={open}
      title={`Save ${what}?`}
      body={name ? "If you don't, they're lost." : "If you don't, it's lost."}
      secondaryLabel="Discard"
      secondaryVariant="destructive"
      confirmLabel="Save"
      widthClassName="w-[400px]"
      onCancel={onCancel}
      onSecondary={onDiscard}
      onConfirm={onSave}
    />
  );
}
