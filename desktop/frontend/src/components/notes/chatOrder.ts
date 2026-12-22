import { notes } from "../../../bridge/models";

// The store's order: pinned chats first, then the most recently written to.
export function sortChats(chats: notes.Chat[]): notes.Chat[] {
  return [...chats].sort(
    (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt - a.updatedAt,
  );
}

function patchChat(chats: notes.Chat[], id: string, patch: Partial<notes.Chat>): notes.Chat[] {
  if (!chats.some((c) => c.id === id)) return chats;
  return sortChats(chats.map((c) => (c.id === id ? notes.Chat.createFrom({ ...c, ...patch }) : c)));
}

export const bumpChat = (chats: notes.Chat[], id: string, updatedAt: number) => patchChat(chats, id, { updatedAt });

export const pinChat = (chats: notes.Chat[], id: string, pinned: boolean) => patchChat(chats, id, { pinned });
