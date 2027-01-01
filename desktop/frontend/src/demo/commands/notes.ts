import { base64ByteLength } from "../../components/imageFit";
import { NEW_CHAT } from "../../components/notes/notesFormat";
import type { CommandMap } from "../backend";
import { originalName, projects, seedData } from "./state";

interface Chat {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  pinned: boolean;
}

interface Attachment {
  // The bytes themselves here, in base64.
  hash: string;
  name: string;
  mimeType: string;
  size: number;
}

interface Message {
  id: string;
  chatId: string;
  ts: number;
  text: string;
  editedAt?: number;
  attachments?: Attachment[];
}

interface Draft {
  chatId: string;
  text: string;
  files: (Attachment & { id: string })[];
}

const MINUTE = 60_000;

let nextId = 1;
const id = (prefix: string) => `${prefix}-${nextId++}`;
const chats = new Map<string, Chat[]>();
const messages = new Map<string, Message[]>();
const drafts = new Map<string, Draft>();

const stored = ({ name, mimeType, data }: { name: string; mimeType: string; data: string }): Attachment => ({
  hash: data,
  name,
  mimeType,
  size: base64ByteLength(data),
});

// A project with seeded notes starts with them in "General"; any other starts
// with no chats, so the page creates "General" as lpm does on first open. A copy
// has its original's.
function chatsOf(name: string): Chat[] {
  const project = originalName(name);
  let list = chats.get(project);
  if (!list) {
    list = [];
    chats.set(project, list);
    const seeded = seedData().notes?.[project];
    if (seeded?.length) {
      const now = Date.now();
      const chat: Chat = { id: id("chat"), title: "General", createdAt: now - 3 * 60 * MINUTE, updatedAt: now - 12 * MINUTE, pinned: false };
      list.push(chat);
      messages.set(
        chat.id,
        seeded.map((text, i) => ({ id: id("note"), chatId: chat.id, ts: now - (seeded.length - i) * 47 * MINUTE, text })),
      );
    }
  }
  return list;
}

function messagesOf(chatId: string): Message[] {
  let list = messages.get(chatId);
  if (!list) {
    list = [];
    messages.set(chatId, list);
  }
  return list;
}

function findMessage(project: string, messageId: unknown): Message | undefined {
  for (const chat of chatsOf(project)) {
    const hit = messagesOf(chat.id).find((m) => m.id === messageId);
    if (hit) return hit;
  }
  return undefined;
}

function draftOf(chatId: string): Draft {
  let draft = drafts.get(chatId);
  if (!draft) {
    draft = { chatId, text: "", files: [] };
    drafts.set(chatId, draft);
  }
  return draft;
}

// The store cuts between words too (notes_store/naming.rs).
function firstWords(text: string): string {
  const line = (text.split("\n").find((l) => l.trim()) ?? "").replace(/[`*]/g, "").trim();
  return line.length <= 32 ? line : `${line.slice(0, 32).replace(/\s+\S*$/, "")}…`;
}

function found(project: string, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const holds = (text: string, word: string) => text.toLowerCase().includes(word);
  return chatsOf(project)
    .flatMap((chat) =>
      messagesOf(chat.id)
        .filter((m) => words.every((w) => holds(m.text, w) || m.attachments?.some((f) => holds(f.name, w))))
        .map((m) => ({
          id: m.id,
          chatId: chat.id,
          chatTitle: chat.title,
          ts: m.ts,
          snippet: m.text.replace(/`/g, ""),
          files: m.attachments?.filter((f) => words.some((w) => holds(f.name, w))).map(({ name, size }) => ({ name, size })),
        })),
    )
    .sort((a, b) => b.ts - a.ts);
}

export const notesCommands: CommandMap = {
  notes_list_drafts: ({ project }) =>
    chatsOf(String(project)).flatMap((c) => {
      const draft = drafts.get(c.id);
      return draft && (draft.text || draft.files.length > 0) ? [draft] : [];
    }),
  notes_save_draft_text: ({ chatId, text }) => {
    draftOf(String(chatId)).text = String(text);
    return null;
  },
  notes_add_draft_file: ({ chatId, id: fileId, file }) => {
    const saved = { id: String(fileId), ...stored(file as { name: string; mimeType: string; data: string }) };
    draftOf(String(chatId)).files.push(saved);
    return saved;
  },
  notes_remove_draft_files: ({ ids }) => {
    for (const draft of drafts.values()) draft.files = draft.files.filter((f) => !(ids as string[]).includes(f.id));
    return null;
  },
  notes_list_chats: ({ project }) =>
    [...chatsOf(String(project))].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt),
  notes_create_chat: ({ project, title }) => {
    const now = Date.now();
    const chat: Chat = { id: id("chat"), title: String(title || "Untitled"), createdAt: now, updatedAt: now, pinned: false };
    chatsOf(String(project)).push(chat);
    return chat;
  },
  notes_rename_chat: ({ project, chatId, title }) => {
    const chat = chatsOf(String(project)).find((c) => c.id === chatId);
    if (chat) chat.title = String(title);
    return null;
  },
  notes_set_chat_pinned: ({ project, chatId, pinned }) => {
    const chat = chatsOf(String(project)).find((c) => c.id === chatId);
    if (chat) chat.pinned = Boolean(pinned);
    return null;
  },
  notes_delete_chat: ({ project, chatId }) => {
    chats.set(
      originalName(String(project)),
      chatsOf(String(project)).filter((c) => c.id !== chatId),
    );
    messages.delete(String(chatId));
    drafts.delete(String(chatId));
    return null;
  },
  notes_list_messages: ({ chatId, limit, beforeId }) => {
    const list = messagesOf(String(chatId));
    const end = beforeId ? list.findIndex((m) => m.id === beforeId) : list.length;
    const stop = end < 0 ? list.length : end;
    return list.slice(Math.max(0, stop - Number(limit || list.length)), stop).reverse();
  },
  notes_add_message: ({ project, chatId, text, attachments }) => {
    const now = Date.now();
    const files = ((attachments ?? []) as { name: string; mimeType: string; data: string }[]).map(stored);
    const message: Message = { id: id("note"), chatId: String(chatId), ts: now, text: String(text) };
    if (files.length > 0) message.attachments = files;
    const list = messagesOf(String(chatId));
    list.push(message);
    const chat = chatsOf(String(project)).find((c) => c.id === chatId);
    if (chat) {
      chat.updatedAt = now;
      if (list.length === 1 && chat.title === NEW_CHAT) chat.title = firstWords(message.text) || files[0]?.name || NEW_CHAT;
    }
    return message;
  },
  notes_read_attachment: ({ hash }) => hash,
  notes_edit_message: ({ project, id: messageId, text }) => {
    const message = findMessage(String(project), messageId);
    if (message) {
      message.text = String(text);
      message.editedAt = Date.now();
    }
    return null;
  },
  notes_delete_message: ({ project, id: messageId }) => {
    const message = findMessage(String(project), messageId);
    if (message) messages.set(message.chatId, messagesOf(message.chatId).filter((m) => m !== message));
    return null;
  },
  notes_search: ({ project, query, limit }) => found(String(project), String(query)).slice(0, Number(limit || 50)),
  notes_mentions: ({ project, query, limit }) => {
    const words = String(query).toLowerCase().split(/\s+/).filter(Boolean);
    return chatsOf(String(project))
      .flatMap((chat) => messagesOf(chat.id).map(({ id, ts, text }) => ({ id, chatTitle: chat.title, ts, text })))
      .filter(({ text }) => text.trim() && words.every((word) => text.toLowerCase().includes(word)))
      .sort((a, b) => b.ts - a.ts)
      .slice(0, Number(limit));
  },
  notes_search_others: ({ project, query, limit }) =>
    [...projects.values()]
      .filter((p) => !p.parentName && p.name !== originalName(String(project)))
      .flatMap((p) => found(p.name, String(query)).map((hit) => ({ ...hit, project: p.name })))
      .sort((a, b) => b.ts - a.ts)
      .slice(0, Number(limit || 50)),
};
