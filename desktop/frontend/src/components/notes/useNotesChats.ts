import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  NotesCreateChat,
  NotesDeleteChat,
  NotesListChats,
  NotesRenameChat,
  NotesSetChatPinned,
} from "../../../bridge/commands";
import { notes } from "../../../bridge/models";
import { toast } from "../../notifications/toast";
import { dropNoteDraft } from "../../store/noteDrafts";
import { pinChat, sortChats } from "./chatOrder";
import { forgetDeletedNotes } from "./noteDeletes";
import { NEW_CHAT } from "./notesFormat";
import { chatsKey, messagesKey, refreshNoteSearch } from "./notesQueries";

interface NotesChatsOptions {
  project: string;
  visible: boolean;
  onCreated: (chat: notes.Chat) => void;
  onDeleted: (id: string) => void;
}

/** A project's chats, and what can be done to them. */
export function useNotesChats({ project, visible, onCreated, onDeleted }: NotesChatsOptions) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: chatsKey(project),
    // A project's first open makes its "General" chat here, so every Notes tab
    // of the project shares the one request.
    queryFn: async () => {
      const listed = (await NotesListChats(project)) ?? [];
      return listed.length > 0 ? listed : [await NotesCreateChat(project, "General")];
    },
    enabled: visible,
    staleTime: 60_000,
  });
  const chats = useMemo<notes.Chat[]>(() => query.data ?? [], [query.data]);
  const change = (next: (chats: notes.Chat[]) => notes.Chat[]) =>
    qc.setQueryData<notes.Chat[]>(chatsKey(project), (prev) => prev && next(prev));

  const create = useMutation({
    mutationFn: async () => NotesCreateChat(project, NEW_CHAT),
    onSuccess: (chat) => {
      qc.setQueryData<notes.Chat[]>(chatsKey(project), (prev) => sortChats([chat, ...(prev ?? [])]));
      onCreated(chat);
    },
    onError: (err) => toast.error(`New chat: ${err}`),
  });

  const rename = useMutation({
    mutationFn: async (input: { id: string; title: string }) => {
      await NotesRenameChat(project, input.id, input.title);
      return input;
    },
    onSuccess: ({ id, title }) => {
      change((all) => all.map((c) => (c.id === id ? notes.Chat.createFrom({ ...c, title }) : c)));
      // The chat list stays in reach beside open search results.
      refreshNoteSearch(qc, project);
    },
    onError: (err) => toast.error(`Rename: ${err}`),
  });

  const pin = useMutation({
    mutationFn: async (input: { id: string; pinned: boolean }) => {
      await NotesSetChatPinned(project, input.id, input.pinned);
      return input;
    },
    onSuccess: ({ id, pinned }) => change((all) => pinChat(all, id, pinned)),
    onError: (err) => toast.error(`Pin: ${err}`),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      await NotesDeleteChat(project, id);
      return id;
    },
    onSuccess: (id) => {
      change((all) => all.filter((c) => c.id !== id));
      qc.removeQueries({ queryKey: messagesKey(project, id) });
      forgetDeletedNotes(project, id);
      dropNoteDraft(project, id);
      onDeleted(id);
      refreshNoteSearch(qc, project);
    },
    onError: (err) => toast.error(`Delete chat: ${err}`),
  });

  return {
    chats,
    opened: query.isSuccess,
    error: query.isError ? query.error : null,
    create: () => create.mutate(),
    rename: (id: string, title: string) => rename.mutate({ id, title }),
    pin: (id: string, pinned: boolean) => pin.mutate({ id, pinned }),
    remove: (id: string) => remove.mutate(id),
  };
}
