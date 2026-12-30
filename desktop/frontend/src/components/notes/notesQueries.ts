import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { notes } from "../../../bridge/models";
import { bumpChat } from "./chatOrder";
import { NEW_CHAT } from "./notesFormat";

export type NotesPages = InfiniteData<notes.Message[], string>;

export const chatsKey = (projectName: string) => ["notes", projectName, "chats"] as const;

export const messagesKey = (projectName: string, chatID: string) => ["notes", projectName, "messages", chatID] as const;

export const searchKey = (projectName: string, query: string) => ["notes", projectName, "search", query] as const;

export const othersKey = (projectName: string, query: string) => ["notes", projectName, "search-others", query] as const;

export const refreshNoteSearch = (qc: QueryClient, projectName: string) =>
  void qc.invalidateQueries({ queryKey: ["notes", projectName, "search"] });

export function showSentNote(qc: QueryClient, projectName: string, note: notes.Message): void {
  qc.setQueryData<NotesPages>(messagesKey(projectName, note.chatId), (prev) => {
    if (!prev) return prev;
    const [first, ...rest] = prev.pages;
    return { ...prev, pages: [[note, ...(first ?? [])], ...rest] };
  });
  const key = chatsKey(projectName);
  const chats = qc.setQueryData<notes.Chat[]>(key, (prev) => prev && bumpChat(prev, note.chatId, note.ts));
  // Its first note has just named it.
  if (chats?.some((c) => c.id === note.chatId && c.title === NEW_CHAT)) void qc.invalidateQueries({ queryKey: key });
}

/** Takes a deleted note out of what is loaded, then reads its chat again: older
 *  notes are asked for by how full the last page is. */
export async function dropDeletedNote(
  qc: QueryClient,
  projectName: string,
  chatID: string,
  id: string,
): Promise<void> {
  const queryKey = messagesKey(projectName, chatID);
  // One read before the delete would bring the note back.
  await qc.cancelQueries({ queryKey });
  qc.setQueryData<NotesPages>(queryKey, (prev) => {
    if (!prev) return prev;
    return { ...prev, pages: prev.pages.map((page) => page.filter((m) => m.id !== id)) };
  });
  void qc.invalidateQueries({ queryKey });
  refreshNoteSearch(qc, projectName);
}
