import { openNews } from "./store/agentNews";
import { useAppStore } from "./store/app";

/** Opens the tab an agent's notification is about, its chat at what it tells of. */
export function openAgentNews(projectName: string, terminalId: string): void {
  openNews(terminalId);
  useAppStore.getState().focusProjectTerminal(projectName, terminalId);
}
