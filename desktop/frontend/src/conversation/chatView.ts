import { useSettingsStore, type ChatView } from "../store/settings";

export const CHAT_VIEWS: readonly ChatView[] = ["focus", "normal", "detailed"];

export const CHAT_VIEW_LABEL: Record<ChatView, string> = {
  focus: "Focus",
  normal: "Normal",
  detailed: "Detailed",
};

export const CHAT_VIEW_SHOWS: Record<ChatView, string> = {
  focus: "Only your prompts and the answers",
  normal: "Each turn's work on one line",
  detailed: "Every step, thought and edit open",
};

export const chatViewOf = (settings: { chatView?: ChatView }): ChatView => settings.chatView ?? "normal";

export const useChatView = (): ChatView => useSettingsStore(chatViewOf);

/** Steps, thoughts and edits draw open until the reader shuts them. */
export const useDetailedChat = () => useChatView() === "detailed";

/** In one change with showing the chat: of two at once, the last would undo the first. */
export function showChatView(view: ChatView): void {
  void useSettingsStore.getState().update({ chatView: view, agentTabView: "conversation" });
}
