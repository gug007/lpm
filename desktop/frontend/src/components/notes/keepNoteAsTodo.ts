import { NotesReadAttachment, SaveClipboardImage } from "../../../bridge/commands";
import type { notes } from "../../../bridge/models";
import { quoteImagePathForPaste } from "../../composerValue";
import { keepWordsAsTodo, todoNotSaved } from "../../todoKeep";

// An SVG isn't a picture an agent can look at.
const isPicture = (a: notes.Attachment) => /^image\/(?!svg)/.test(a.mimeType ?? "");

// The text of a note of `projectName` as a to-do of `tabProject`, with its
// pictures under it: each is written to a file, which the to-do keeps a copy of.
export async function keepNoteAsTodo(projectName: string, tabProject: string, note: notes.Message): Promise<void> {
  let paths: string[];
  try {
    paths = await Promise.all(
      (note.attachments ?? []).filter(isPicture).map(async (a: notes.Attachment) =>
        quoteImagePathForPaste(await SaveClipboardImage(await NotesReadAttachment(projectName, a.hash), a.mimeType)),
      ),
    );
  } catch (e) {
    todoNotSaved(e);
    return;
  }
  await keepWordsAsTodo(tabProject, [note.text.trim(), paths.join(" ")].filter(Boolean).join("\n"));
}
