import {
  MessageHistoryAdd,
  MessageHistoryClear,
  MessageHistoryCreateFolder,
  MessageHistoryDelete,
  MessageHistoryDeleteFolder,
  MessageHistoryFolders,
  MessageHistoryQuery,
  MessageHistoryRenameFolder,
  MessageHistoryRestore,
  MessageHistorySaveDraft,
  MessageHistorySetFolder,
  MessageHistoryToggleFavorite,
} from "../../bridge/commands";
import { originalProjectName } from "../projectOriginal";
import { queryClient } from "../queryClient";
import { useAppStore } from "./app";

// Terminal composer message history is stored in SQLite (~/.lpm/message-history.db)
// via the backend commands. This module is a thin typed client: the popover pages
// results with keyset pagination through React Query, and every mutation
// invalidates that cache so open lists refetch. There's no in-memory mirror — the
// database is the single source of truth, which keeps it correct across windows.

export interface HistoryMessage {
  seq: number; // monotonic row id; stable sort key and React key
  id: string;
  text: string; // serialized with "[Image #N]" tokens, as in the composer
  projectName: string;
  terminalId: string;
  terminalLabel: string;
  at: number; // epoch ms
  favorite: boolean;
  folderId: string | null;
  isDraft: boolean; // saved-but-unsent prompt, reopenable from the popover
  images: Record<string, string>; // "[Image #N]" token index -> resolved file path
  // How often it was sent, in the scope listed; absent for once. A row stands
  // for all of them, and so do its star, its folder and Delete.
  sends?: number;
  // The row each computer has for it, when more than one does.
  parts?: HistoryMessage[];
  // The paired computer it was typed on (slug) and that computer's name; absent
  // for this computer's own messages.
  machine?: string;
  machineName?: string;
}

// A message as it was when it was deleted or written over, for restoreMessage to
// put back in its place.
export interface KeptMessage extends HistoryMessage {
  originalProject: string;
  // The other sends of the same prompt.
  others?: KeptMessage[];
}

// A prompt as it's sent or saved. `draftId` is the draft it was opened from,
// which becomes this message rather than staying beside it.
export type HistoryEntry = Pick<
  HistoryMessage,
  "text" | "projectName" | "terminalId" | "terminalLabel" | "images"
> & { draftId?: string };

// `before` is the draft it was written over, if it was opened from one.
export interface SavedDraftRow {
  id: string;
  before: KeptMessage | null;
}

export interface Folder {
  id: string;
  name: string;
  count: number;
}

export type HistoryScope = "project" | "all";

// A collection filter: "all" = no filter, "favorites", "drafts", or a folder id.
export const COLLECTION_ALL = "all";
export const COLLECTION_FAVORITES = "favorites";
export const COLLECTION_DRAFTS = "drafts";
// Prompts waiting to be sent later. Not a query on this history: the list lives
// with the send-later schedule (store/sendLater.ts).
export const COLLECTION_SCHEDULED = "scheduled";

export interface HistoryFilter {
  scope: HistoryScope;
  terminalId: string;
  projectName: string;
  terminalLabel: string;
  collection: string;
  search: string;
}

export interface HistoryCursor {
  at: number;
  seq: number;
  machine?: string;
}

export const HISTORY_PAGE_SIZE = 60;
const RECALL_LIMIT = 100;
export const MESSAGE_HISTORY_KEY = "messageHistory";
export const FOLDERS_KEY = "messageHistoryFolders";

// "This project" is a project's original and every copy of it. Named here, from
// the project list, because the backend can't look up a paired computer's.
function originalOf(projectName: string): string {
  return originalProjectName(projectName, useAppStore.getState().projects);
}

// Fetch one page newest-first, this computer's history merged with every
// connected paired computer's; pass the last row's {at, seq, machine} as the
// cursor to get the next page.
export async function queryHistory(
  filter: HistoryFilter,
  cursor: HistoryCursor | null,
  limit = HISTORY_PAGE_SIZE,
  everySend = false,
): Promise<HistoryMessage[]> {
  const rows = await MessageHistoryQuery({
    ...filter,
    originalProject: originalOf(filter.projectName),
    cursorAt: cursor?.at ?? null,
    cursorSeq: cursor?.seq ?? null,
    cursorMachine: cursor?.machine ?? null,
    limit,
    machines: true,
    everySend,
  });
  return Array.isArray(rows) ? (rows as HistoryMessage[]) : [];
}

// The prompts sent in a project, newest first, for ↑ in its composers: every
// send, as it says which tab each was sent in. Empty
// when the history can't be read: a failure only costs the recall.
export async function recallHistory(projectName: string): Promise<HistoryMessage[]> {
  const filter: HistoryFilter = {
    scope: "project",
    terminalId: "",
    projectName,
    terminalLabel: "",
    collection: COLLECTION_ALL,
    search: "",
  };
  const rows = await queryHistory(filter, null, RECALL_LIMIT, true).catch(() => []);
  return rows.filter((row) => !row.isDraft);
}

export async function listFolders(): Promise<Folder[]> {
  const folders = await MessageHistoryFolders();
  return Array.isArray(folders) ? (folders as Folder[]) : [];
}

// Messages and folder membership both affect folder counts and list contents, so
// folder membership/counts.
function invalidateHistory(): void {
  void queryClient.invalidateQueries({ queryKey: [MESSAGE_HISTORY_KEY] });
}

function invalidateFolders(): void {
  void queryClient.invalidateQueries({ queryKey: [FOLDERS_KEY] });
}

export function recordMessage(entry: HistoryEntry): void {
  const text = entry.text.trimEnd();
  if (!text.trim()) return;
  // The backend assigns id + timestamp (single source of truth for ordering).
  void MessageHistoryAdd({
    text,
    projectName: entry.projectName,
    originalProject: originalOf(entry.projectName),
    terminalId: entry.terminalId,
    terminalLabel: entry.terminalLabel,
    images: entry.images,
    draftId: entry.draftId,
  })
    .then(invalidateHistory)
    .catch(() => {});
}

// Persist the composer's current prompt as an unsent draft. Same shape as a
// send, but flagged as a draft so it can be reopened later; unlike a send it's
// never de-duped. Resolves once stored (rejecting on a backend failure) so the
// caller can keep the prompt in the field until the write actually lands. The
// id is empty when there was nothing to store.
export async function saveDraft(entry: HistoryEntry): Promise<SavedDraftRow> {
  const text = entry.text.trimEnd();
  if (!text.trim()) return { id: "", before: null };
  const saved = (await MessageHistorySaveDraft({
    text,
    projectName: entry.projectName,
    originalProject: originalOf(entry.projectName),
    terminalId: entry.terminalId,
    terminalLabel: entry.terminalLabel,
    images: entry.images,
    draftId: entry.draftId,
  })) as SavedDraftRow | null;
  invalidateHistory();
  return { id: saved?.id ?? "", before: saved?.before ?? null };
}

const partsOf = (message: Pick<HistoryMessage, "id" | "favorite" | "parts">) => message.parts ?? [message];

// Stars every send of a message listed in `scope`, or takes the star off them.
export function toggleFavorite(message: HistoryMessage, scope: HistoryScope): void {
  const turned = partsOf(message).filter((part) => part.favorite === message.favorite);
  void Promise.all(turned.map((part) => MessageHistoryToggleFavorite(part.id, scope)))
    .catch(() => {})
    .finally(invalidateHistory);
}

// Takes a message out of history (regardless of favorite/folder), every send of
// it in the scope it was listed in. Resolves with what restoreMessage puts back,
// null from a paired computer whose lpm is too old to hand it over.
export async function deleteMessage(id: string, scope: HistoryScope = "project"): Promise<KeptMessage | null> {
  const kept = (await MessageHistoryDelete(id, scope)) as KeptMessage | null;
  invalidateHistory();
  invalidateFolders();
  return kept ?? null;
}

export async function restoreMessage(message: KeptMessage): Promise<void> {
  await MessageHistoryRestore(message);
  invalidateHistory();
  invalidateFolders();
}

// Undoes saveDraft: the draft it was written over comes back.
export async function unsaveDraft({ id, before }: SavedDraftRow): Promise<void> {
  if (before) await restoreMessage(before);
  if (id && id !== before?.id) await deleteMessage(id);
}

export function clearHistory(filter: HistoryFilter): void {
  void MessageHistoryClear(
    filter.scope,
    filter.terminalId,
    filter.projectName,
    filter.terminalLabel,
    originalOf(filter.projectName),
  )
    .then(invalidateHistory)
    .catch(() => {});
}

export function setMessageFolder(messageId: string, folderId: string | null, scope: HistoryScope): void {
  void MessageHistorySetFolder(messageId, folderId, scope)
    .then(() => {
      invalidateHistory();
      invalidateFolders();
    })
    .catch(() => {});
}

export async function createFolder(name: string): Promise<Folder | null> {
  try {
    const folder = (await MessageHistoryCreateFolder(name)) as Folder;
    invalidateFolders();
    return folder;
  } catch {
    return null;
  }
}

export async function renameFolder(id: string, name: string): Promise<void> {
  if (!name.trim()) return;
  await MessageHistoryRenameFolder(id, name).catch(() => {});
  invalidateFolders();
}

export function deleteFolder(id: string): void {
  void MessageHistoryDeleteFolder(id)
    .then(() => {
      invalidateHistory();
      invalidateFolders();
    })
    .catch(() => {});
}
