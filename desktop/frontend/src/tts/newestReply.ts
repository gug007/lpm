import { useEffect, type RefObject } from "react";

// The newest reply of each chat drawn, read as its own Read aloud button would,
// so its words are marked as they're heard. A chat goes by what scrolls it.
export interface NewestReply {
  /** The reply as the agent wrote it. */
  markdown: string;
  read: () => void;
}

type Chat = RefObject<HTMLElement | null>;

const replies = new Map<Chat, NewestReply>();

export const newestReply = (chat: Chat): NewestReply | undefined => replies.get(chat);

/** `read` is null for a reply that isn't its chat's newest, or can't be read. */
export function useNewestReply(chat: Chat, markdown: string, read: (() => void) | null): void {
  useEffect(() => {
    if (!read) return;
    const mine: NewestReply = { markdown, read };
    replies.set(chat, mine);
    return () => {
      if (replies.get(chat) === mine) replies.delete(chat);
    };
  }, [chat, markdown, read]);
}
