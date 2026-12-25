import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { NotesAddMessage } from "../../../bridge/commands";
import { toast } from "../../notifications/toast";
import { noteNotSent, noteSent, startSendingNote } from "../../store/noteDrafts";
import { asAttachment } from "./draftFiles";
import { showSentNote } from "./notesQueries";

/** Sends what is written in a chat, which stays in its box until it has landed.
 *  Not a mutation, so it holds on to no file's bytes afterwards and finishes
 *  the same once the tab is gone. */
export function useSendNote(projectName: string, onLanded: () => void): (chatID: string) => Promise<void> {
  const qc = useQueryClient();
  return useCallback(
    async (chatID) => {
      const draft = startSendingNote(projectName, chatID);
      if (!draft) return;
      try {
        const attachments = await Promise.all(draft.files.map((f) => asAttachment(projectName, f)));
        const note = await NotesAddMessage(projectName, chatID, draft.text, attachments);
        noteSent(projectName, chatID, draft);
        onLanded();
        showSentNote(qc, projectName, note);
      } catch (err) {
        noteNotSent(projectName, chatID);
        toast.error(`Send: ${err}`);
      }
    },
    [qc, projectName, onLanded],
  );
}
