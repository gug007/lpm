import type { CommandMap } from "../backend";
import { seedData } from "./state";

interface Chat {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  pinned: boolean;
}

interface Message {
  id: string;
  chatId: string;
  ts: number;
  text: string;
  editedAt?: number;
}

interface Draft {
  chatId: string;
  text: string;
  files: { id: string; hash: string; name: string; mimeType: string; size: number }[];
}

const MINUTE = 60_000;

let nextId = 1;
const id = (prefix: string) => `${prefix}-${nextId++}`;
const chats = new Map<string, Chat[]>();
const messages = new Map<string, Message[]>();
const drafts = new Map<string, Draft>();

// A project with seeded notes starts with them in "General"; any other starts
// with no chats, so the page creates "General" as lpm does on first open.
function chatsOf(project: string): Chat[] {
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
    const { name, mimeType, data } = file as { name: string; mimeType: string; data: string };
    const saved = { id: String(fileId), hash: data, name, mimeType, size: Math.floor((data.length * 3) / 4) };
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
      String(project),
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
  notes_add_message: ({ project, chatId, text }) => {
    const now = Date.now();
    const message: Message = { id: id("note"), chatId: String(chatId), ts: now, text: String(text) };
    messagesOf(String(chatId)).push(message);
    const chat = chatsOf(String(project)).find((c) => c.id === chatId);
    if (chat) chat.updatedAt = now;
    return message;
  },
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
  notes_search: ({ project, query, limit }) => {
    const needle = String(query).toLowerCase();
    return chatsOf(String(project))
      .flatMap((chat) =>
        messagesOf(chat.id)
          .filter((m) => m.text.toLowerCase().includes(needle))
          .map((m) => ({ id: m.id, chatId: chat.id, chatTitle: chat.title, ts: m.ts, snippet: m.text })),
      )
      .slice(0, Number(limit || 50));
  },
};
