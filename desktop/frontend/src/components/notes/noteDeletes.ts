import { useMemo } from "react";
import { create } from "zustand";
import { NotesDeleteMessage } from "../../../bridge/commands";
import { toast } from "../../notifications/toast";
import { onPageHide } from "../../onPageHide";

export const NOTE_UNDO_MS = 5000;

export interface DeletedNote {
  id: string;
  project: string;
  chatID: string;
}

// Kept outside the page, so a delete still lands, or is undone, after the Notes
// tab that asked for it has closed.
const useDeletedNotes = create<{ notes: DeletedNote[] }>(() => ({ notes: [] }));

// Those the message still offers to undo, and what each does once it's gone.
const undoable = new Map<string, () => Promise<void>>();

const toastOf = (id: string) => `note-deleted-${id}`;

function settle(id: string): void {
  useDeletedNotes.setState((s) => ({ notes: s.notes.filter((n) => n.id !== id) }));
}

// Taken once, by Undo or by the delete, whichever comes first.
function claim(id: string): (() => Promise<void>) | undefined {
  const land = undoable.get(id);
  undoable.delete(id);
  return land;
}

// Already deleted on a phone or in another window, or with its chat.
const alreadyGone = (err: unknown) => String(err).includes("no rows in result set");

/** Deletes a note once its Undo message is gone: until then it's only out of
 *  sight, so undoing needs nothing back. `deleted` takes it out of the lists
 *  that hold it before it stops being hidden. */
export function deleteNoteLater(note: DeletedNote, deleted: () => Promise<void>): void {
  const { id, project } = note;
  if (useDeletedNotes.getState().notes.some((n) => n.id === id)) return;
  hookUnload();
  useDeletedNotes.setState((s) => ({ notes: [...s.notes, note] }));
  undoable.set(id, async () => {
    try {
      await NotesDeleteMessage(project, id);
    } catch (err) {
      if (!alreadyGone(err)) {
        settle(id);
        toast.error(`Couldn't delete the note: ${String(err)}`);
        return;
      }
    }
    await deleted();
    settle(id);
  });
  toast("Note deleted", {
    // One card each: they all read the same.
    id: toastOf(id),
    duration: NOTE_UNDO_MS,
    action: {
      label: "Undo",
      onClick: () => {
        if (claim(id)) settle(id);
      },
    },
    // Undo closes the message too, and is heard just after it has.
    onClose: () => queueMicrotask(() => void claim(id)?.()),
  });
}

/** The chat was deleted with its notes: nothing is left to delete or undo. */
export function forgetDeletedNotes(project: string, chatID: string): void {
  for (const note of useDeletedNotes.getState().notes) {
    if (note.project !== project || note.chatID !== chatID || !claim(note.id)) continue;
    settle(note.id);
    toast.dismiss(toastOf(note.id));
  }
}

/** The project's notes that are deleted, or about to be. */
export function useDeletedNoteIds(project: string): ReadonlySet<string> {
  const notes = useDeletedNotes((s) => s.notes);
  return useMemo(() => new Set(notes.filter((n) => n.project === project).map((n) => n.id)), [notes, project]);
}

// Its message goes with the window.
const hookUnload = onPageHide(() => {
  for (const id of [...undoable.keys()]) void claim(id)?.();
});
