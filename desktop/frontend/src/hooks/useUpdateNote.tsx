import { useEffect } from "react";
import { GetVersion, TakeUpdateNote } from "../../bridge/commands";
import { UpdateNotes } from "../components/UpdateNotes";
import { toast } from "../notifications/toast";
import { openReleasePage } from "../releasePage";
import { loadReleaseNotes } from "../store/releaseNotes";
import {
  dropUpdateNote,
  joinNotes,
  keepUpdateNote,
  restartStoppedWork,
  restartSummary,
  unreadUpdateNote,
  type UpdateNote,
} from "../updateNote";

const TOAST_ID = "lpm-updated";

const remeasure = () => toast.remeasure(TOAST_ID);

function tell(note: UpdateNote, stays: boolean) {
  if (stays) keepUpdateNote(note);
  loadReleaseNotes(note.from, note.to);
  const openPage = () => {
    toast.dismiss(TOAST_ID);
    openReleasePage(note.to);
  };
  toast.success(`lpm updated to ${note.to}`, {
    id: TOAST_ID,
    description: restartSummary(note.restart) || undefined,
    duration: stays ? Infinity : undefined,
    hideCountdown: true,
    fold: {
      label: "What's new",
      content: <UpdateNotes since={note.from} until={note.to} onOpenPage={openPage} onResize={remeasure} />,
    },
    onClose: dropUpdateNote,
  });
}

/** Says which update lpm came back from, and what its restart did to the work
 *  running then. It closes by itself only after an update someone watched that
 *  stopped nothing; any other stays until it's read or closed, in this lpm or
 *  the next. */
export async function tellUpdateNote(): Promise<void> {
  const note: (UpdateNote & { unattended?: boolean }) | null = await TakeUpdateNote();
  const unread = unreadUpdateNote();
  if (note) {
    const { from, to, restart } = joinNotes(unread, note);
    tell({ from, to, restart }, !!unread || !!note.unattended || restartStoppedWork(restart));
  } else if (unread && unread.to === (await GetVersion())) {
    tell(unread, true);
  }
}

export function useUpdateNote() {
  useEffect(() => {
    tellUpdateNote().catch(() => {});
  }, []);
}
