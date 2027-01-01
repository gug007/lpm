import { createElement, useEffect, useState } from "react";
import { UnsavedChangesDialog } from "../components/ui/UnsavedChangesDialog";
import { sentence } from "../remoteStatus";

interface DiscardGuardOptions {
  // The host modal's open flag — re-opening it dismisses a stale confirmation.
  open: boolean;
  // What the form edits, as its list shows it, or null for a new one.
  name: string | null;
  // What a new one is called: "action", "automation".
  noun: string;
  // A getter, not a value: comparing drafts can be expensive, so it runs only
  // when a close is requested.
  isDirty: () => boolean;
  // Why the form can't be saved as it is, or null. Read only while asking.
  blocked: () => string | null | undefined;
  saving?: boolean;
  onClose: () => void;
  // The form stays open after all.
  onStay?: () => void;
  // Closes the form itself once saved, and leaves it open when that fails.
  onSave: () => void;
}

export function useDiscardGuard({
  open,
  name,
  noun,
  isDirty,
  blocked,
  saving = false,
  onClose,
  onStay,
  onSave,
}: DiscardGuardOptions) {
  const [guardOpen, setGuardOpen] = useState(false);

  useEffect(() => {
    if (open) setGuardOpen(false);
  }, [open]);

  const requestClose = () => {
    if (saving) return;
    if (isDirty()) setGuardOpen(true);
    else onClose();
  };

  const problem = guardOpen ? blocked() : null;
  const leaving = (act: () => void) => () => {
    setGuardOpen(false);
    act();
  };
  const dialog = createElement(UnsavedChangesDialog, {
    open: guardOpen,
    name,
    noun,
    blocked: problem ? sentence(problem) : null,
    onCancel: leaving(() => onStay?.()),
    onDiscard: leaving(onClose),
    onSave: leaving(onSave),
  });

  return { requestClose, guardOpen, dialog };
}
