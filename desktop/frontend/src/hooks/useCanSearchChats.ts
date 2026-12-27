import { IS_MIRROR_WINDOW } from "../mirror";
import { chatsSearched } from "../palette/usePaletteChats";
import { useAppStore } from "../store/app";

/** Whether the palette's Chats search looks inside this project's conversations.
 *  A project in its own window has no palette there. */
export function useCanSearchChats(projectName: string): boolean {
  return useAppStore(
    (s) => !IS_MIRROR_WINDOW && s.projects.some((p) => p.name === projectName && chatsSearched(p)),
  );
}
