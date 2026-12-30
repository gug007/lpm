import { useEffect, useState } from "react";

export const activeChatStorageKey = (project: string) => `notes:activeChat:${project}`;

/** The chat on screen, kept for the next time its project's notes open. The
 *  first one stands in when the picked one no longer exists (deleted elsewhere,
 *  or first ever load for this project). */
export function useActiveChat(project: string, chats: readonly { id: string }[]) {
  const [picked, setPicked] = useState<string | null>(() => window.localStorage.getItem(activeChatStorageKey(project)));
  const active = chats.length === 0 || chats.some((c) => c.id === picked) ? picked : chats[0].id;
  useEffect(() => {
    if (active) window.localStorage.setItem(activeChatStorageKey(project), active);
  }, [active, project]);
  return [active, setPicked] as const;
}
