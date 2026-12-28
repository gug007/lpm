import { tabInUse } from "./agentToasts";
import { useSettingsStore } from "./store/settings";

/** Whether the tab is on screen showing its chat, not its terminal. */
export const chatInUse = (project: string, terminalId: string | null): boolean =>
  useSettingsStore.getState().agentTabView === "conversation" && tabInUse(project, terminalId);
