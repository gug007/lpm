import { useSettingsStore, type ChatDensity } from "../store/settings";

export const CHAT_DENSITIES: readonly ChatDensity[] = ["comfortable", "compact"];

export const CHAT_DENSITY_LABEL: Record<ChatDensity, string> = {
  comfortable: "Comfortable",
  compact: "Compact",
};

export function useChatDensity(): ChatDensity {
  return useSettingsStore((s) => s.chatDensity ?? "compact");
}

export const useCompactChat = () => useChatDensity() === "compact";

/** In one change with showing the chat: of two at once, the last would undo the first. */
export function showChatDensity(density: ChatDensity): void {
  void useSettingsStore.getState().update({ chatDensity: density, agentTabView: "conversation" });
}
