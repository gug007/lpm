import { useCallback, useMemo } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { NotesEditMessage, NotesListMessages } from "../../../bridge/commands";
import { notes } from "../../../bridge/models";
import { toast } from "../../notifications/toast";
import { bumpChat } from "./chatOrder";
import { deleteNoteLater, useDeletedNoteIds } from "./noteDeletes";
import { chatsKey, dropDeletedNote, messagesKey, type NotesPages } from "./notesQueries";

const PAGE_SIZE = 50;

/** One chat's notes, newest first, older ones a page at a time. */
export function useNoteMessages(project: string, chatID: string | null, visible: boolean) {
  const qc = useQueryClient();
  const query = useInfiniteQuery({
    queryKey: messagesKey(project, chatID ?? ""),
    queryFn: async ({ pageParam }) =>
      chatID ? ((await NotesListMessages(project, chatID, PAGE_SIZE, pageParam)) ?? []) : [],
    initialPageParam: "",
    getNextPageParam: (last) => (last.length === PAGE_SIZE ? last[last.length - 1].id : undefined),
    enabled: visible && !!chatID,
  });

  // Out of sight here while their message still offers Undo.
  const deletedIDs = useDeletedNoteIds(project);
  const messages = useMemo<notes.Message[]>(
    () => query.data?.pages.flat().filter((m) => !deletedIDs.has(m.id)) ?? [],
    [query.data, deletedIDs],
  );

  const { mutate: editMessage } = useMutation({
    // chatID rides the input so onSuccess doesn't depend on a closure that
    // may have rotated (user switched chats before the response landed).
    mutationFn: async (input: { id: string; chatID: string; text: string }) => {
      await NotesEditMessage(project, input.id, input.text);
      return input;
    },
    onSuccess: ({ id, chatID, text }) => {
      const ts = Date.now();
      qc.setQueryData<NotesPages>(messagesKey(project, chatID), (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          pages: prev.pages.map((page) =>
            page.map((m) => (m.id === id ? notes.Message.createFrom({ ...m, text, editedAt: ts }) : m)),
          ),
        };
      });
      // Mirror the store's chat recency bump so the sidebar re-sorts.
      qc.setQueryData<notes.Chat[]>(chatsKey(project), (prev) => prev && bumpChat(prev, chatID, ts));
    },
    onError: (err) => toast.error(`Edit: ${err}`),
  });

  // Stable, so NoteRow's memo holds when the page re-renders. chatID comes from
  // the note, not the active selection, so edits and deletes land in the
  // correct chat even if the user switches mid-flight.
  const save = useCallback(
    (id: string, chatID: string, text: string) => editMessage({ id, chatID, text }),
    [editMessage],
  );
  const remove = useCallback(
    (id: string, chatID: string) =>
      deleteNoteLater({ id, project, chatID }, () => dropDeletedNote(qc, project, chatID, id)),
    [qc, project],
  );
  return { query, messages, save, remove };
}
