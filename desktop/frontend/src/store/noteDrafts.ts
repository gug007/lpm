import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";
import {
  NotesAddDraftFile,
  NotesListDrafts,
  NotesRemoveDraftFiles,
  NotesSaveDraftText,
} from "../../bridge/commands";
import type { notes } from "../../bridge/models";
import { bytesToBase64 } from "../download";
import { onPageHide } from "../onPageHide";
import { peerLacks } from "../peer/lacks";
import { isPeerName, PEER_UPLOAD_MAX_BYTES } from "../peer/markers";

// A file waiting to go with a note: its bytes, or once they are saved with the
// draft, the hash that reads them back.
export interface DraftFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  data?: Uint8Array;
  hash?: string;
}

export interface NoteDraft {
  text: string;
  files: DraftFile[];
}

interface NoteDraftsState {
  drafts: Record<string, NoteDraft>;
  // Chats whose note is on its way.
  sending: Record<string, true>;
}

const SAVE_MS = 500;
const NOTHING: NoteDraft = { text: "", files: [] };

// The note being written in each chat, whichever chat or project is on screen.
// Saved with the project's notes, which are encrypted: a note can hold a
// password, so nothing of it goes to localStorage or a log.
const useNoteDrafts = create<NoteDraftsState>(() => ({ drafts: {}, sending: {} }));

const keyOf = (project: string, chatID: string) => `${project}\n${chatID}`;

const isBlank = ({ text, files }: NoteDraft) => text.trim() === "" && files.length === 0;

const draftAt = (key: string) => useNoteDrafts.getState().drafts[key] ?? NOTHING;

function put(key: string, draft: NoteDraft): void {
  useNoteDrafts.setState(({ drafts }) => {
    const next = { ...drafts, [key]: draft };
    if (draft.text === "" && draft.files.length === 0) delete next[key];
    return { drafts: next };
  });
}

// What a chat's saved draft lacks so far.
interface Unsaved {
  edits: number;
  text: boolean;
  timer?: ReturnType<typeof setTimeout>;
  // Saves run one after another, so an older one never lands on a newer.
  queue: Promise<void>;
  running: number;
}

const unsaved = new Map<string, Unsaved>();
const deletedChats = new Set<string>();
// Projects on a computer whose lpm has no drafts yet: theirs last as long as
// this window.
const unsaveable = new Set<string>();

function unsavedAt(key: string): Unsaved {
  let at = unsaved.get(key);
  if (!at) {
    at = { edits: 0, text: false, queue: Promise.resolve(), running: 0 };
    unsaved.set(key, at);
  }
  return at;
}

// A save that fails leaves the draft here, for as long as this window is open.
function enqueue(key: string, work: () => Promise<unknown>): Promise<void> {
  const at = unsavedAt(key);
  at.running += 1;
  at.queue = at.queue
    .then(work)
    .then(() => {}, () => {})
    .then(() => {
      at.running -= 1;
    });
  return at.queue;
}

function saveText(project: string, chatID: string): void {
  const key = keyOf(project, chatID);
  const at = unsavedAt(key);
  clearTimeout(at.timer);
  at.timer = undefined;
  if (unsaveable.has(project)) return;
  void enqueue(key, async () => {
    if (!at.text || deletedChats.has(key)) return;
    const { text } = draftAt(key);
    await NotesSaveDraftText(project, chatID, text);
    if (draftAt(key).text === text) at.text = false;
  });
}

function flush(): void {
  for (const [key, at] of unsaved) {
    if (at.timer === undefined) continue;
    clearTimeout(at.timer);
    at.timer = undefined;
    const [project, chatID] = key.split("\n");
    void NotesSaveDraftText(project, chatID, draftAt(key).text).catch(() => {});
  }
}

const hookUnload = onPageHide(flush);

export function setNoteDraftText(project: string, chatID: string, text: string): void {
  hookUnload();
  const key = keyOf(project, chatID);
  const at = unsavedAt(key);
  at.edits += 1;
  at.text = true;
  put(key, { ...draftAt(key), text });
  if (!unsaveable.has(project)) at.timer ??= setTimeout(() => saveText(project, chatID), SAVE_MS);
}

/** Files for the note of `chatID`, which may not be the chat on screen by the
 *  time they are read. */
export function addNoteDraftFiles(project: string, chatID: string, files: DraftFile[]): void {
  const key = keyOf(project, chatID);
  if (files.length === 0 || deletedChats.has(key)) return;
  unsavedAt(key).edits += 1;
  put(key, { ...draftAt(key), files: [...draftAt(key).files, ...files] });
  if (unsaveable.has(project)) return;
  for (const file of files) {
    // One message to a connected computer holds no more than this.
    if (isPeerName(project) && file.size > PEER_UPLOAD_MAX_BYTES) continue;
    void enqueue(key, () => saveFile(project, chatID, file));
  }
}

async function saveFile(project: string, chatID: string, { id, name, mimeType, data }: DraftFile): Promise<void> {
  const key = keyOf(project, chatID);
  const wanted = () => draftAt(key).files.some((f) => f.id === id);
  if (!data || !wanted()) return;
  const saved: notes.DraftFile = await NotesAddDraftFile(project, chatID, id, { name, mimeType, data: bytesToBase64(data) });
  if (!wanted()) return;
  const draft = draftAt(key);
  put(key, {
    ...draft,
    files: draft.files.map((f) => (f.id === id ? { ...f, hash: saved.hash, data: undefined } : f)),
  });
}

function takeFiles(project: string, chatID: string, ids: string[]): void {
  const key = keyOf(project, chatID);
  const draft = draftAt(key);
  const gone = draft.files.filter((f) => ids.includes(f.id));
  if (gone.length === 0) return;
  unsavedAt(key).edits += 1;
  put(key, { ...draft, files: draft.files.filter((f) => !ids.includes(f.id)) });
  if (unsaveable.has(project)) return;
  void enqueue(key, () =>
    NotesRemoveDraftFiles(
      project,
      gone.map((f) => f.id),
    ),
  );
}

export const removeNoteDraftFile = (project: string, chatID: string, id: string) => takeFiles(project, chatID, [id]);

/** The note to send from `chatID`, or null while one is already on its way or
 *  there is nothing to send. `noteSent` or `noteNotSent` ends it. */
export function startSendingNote(project: string, chatID: string): NoteDraft | null {
  const key = keyOf(project, chatID);
  const draft = draftAt(key);
  if (useNoteDrafts.getState().sending[key] || isBlank(draft)) return null;
  useNoteDrafts.setState(({ sending }) => ({ sending: { ...sending, [key]: true } }));
  return draft;
}

export function noteNotSent(project: string, chatID: string): void {
  useNoteDrafts.setState(({ sending }) => {
    const { [keyOf(project, chatID)]: _, ...rest } = sending;
    return { sending: rest };
  });
}

/** Clears what was sent; what was written or added while it was on its way stays. */
export function noteSent(project: string, chatID: string, sent: NoteDraft): void {
  noteNotSent(project, chatID);
  const { text } = draftAt(keyOf(project, chatID));
  const left = text.startsWith(sent.text) ? text.slice(sent.text.length).trimStart() : text;
  setNoteDraftText(project, chatID, left);
  saveText(project, chatID);
  takeFiles(
    project,
    chatID,
    sent.files.map((f) => f.id),
  );
}

/** The chat is deleted, and what was saved of its draft with it. */
export function dropNoteDraft(project: string, chatID: string): void {
  const key = keyOf(project, chatID);
  deletedChats.add(key);
  clearTimeout(unsaved.get(key)?.timer);
  unsaved.delete(key);
  put(key, NOTHING);
}

// How many edits a chat's draft has had, or -1 while some aren't saved yet.
function settledAt(key: string): number {
  const at = unsaved.get(key);
  if (!at) return 0;
  return at.text || at.running > 0 ? -1 : at.edits;
}

const fromSaved = ({ id, name, mimeType, size, hash }: notes.DraftFile): DraftFile => ({ id, name, mimeType, size, hash });

/** Brings in the project's saved drafts: after a restart, or once another
 *  window has written to them. A chat being written in here keeps what it has. */
export async function loadNoteDrafts(project: string): Promise<void> {
  const before = new Map([...unsaved.keys()].map((key) => [key, settledAt(key)]));
  let saved: notes.Draft[];
  try {
    saved = (await NotesListDrafts(project)) ?? [];
    unsaveable.delete(project);
  } catch (err) {
    if (peerLacks("notes_list_drafts", err)) unsaveable.add(project);
    return;
  }
  const rows = new Map(saved.map((d) => [keyOf(project, d.chatId), d]));
  const { drafts } = useNoteDrafts.getState();
  const here = Object.keys(drafts).filter((key) => key.startsWith(`${project}\n`));
  for (const key of new Set([...rows.keys(), ...here])) {
    const was = before.get(key) ?? 0;
    if (was < 0 || settledAt(key) !== was || deletedChats.has(key)) continue;
    const row = rows.get(key);
    const now = draftAt(key);
    const files = [...(row?.files ?? []).map(fromSaved), ...now.files.filter((f) => !f.hash)];
    const same = files.length === now.files.length && files.every((f, i) => f.id === now.files[i].id);
    const text = row?.text ?? "";
    if (text !== now.text || !same) put(key, { text, files });
  }
}

/** The note being written in a chat. */
export function useNoteDraft(project: string, chatID: string | null): NoteDraft {
  return useNoteDrafts((s) => (chatID && s.drafts[keyOf(project, chatID)]) || NOTHING);
}

export function useSendingNote(project: string, chatID: string | null): boolean {
  return useNoteDrafts((s) => !!chatID && !!s.sending[keyOf(project, chatID)]);
}

/** The project's chats with a note started and not sent. */
export function useDraftChats(project: string): readonly string[] {
  return useNoteDrafts(
    useShallow((s) =>
      Object.keys(s.drafts)
        .filter((key) => key.startsWith(`${project}\n`) && !isBlank(s.drafts[key]))
        .map((key) => key.slice(project.length + 1)),
    ),
  );
}
