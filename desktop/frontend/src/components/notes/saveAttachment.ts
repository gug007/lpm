import { NotesReadAttachment, NotesSaveAttachment, NotesSaveAttachmentData } from "../../../bridge/commands";
import type { notes } from "../../../bridge/models";
import { toast } from "../../notifications/toast";
import { isPeerName } from "../../peer/markers";

export async function saveAttachment(projectName: string, { name, hash }: notes.Attachment): Promise<void> {
  try {
    // A paired machine's attachment is saved here, where the folder is picked.
    const path = isPeerName(projectName)
      ? await NotesSaveAttachmentData(name, await NotesReadAttachment(projectName, hash))
      : await NotesSaveAttachment(projectName, hash, name);
    if (path) toast.success(`Saved to ${path}`);
  } catch (err) {
    toast.error(`Save: ${err}`);
  }
}
