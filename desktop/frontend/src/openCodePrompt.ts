import { useTerminalTargets } from "./store/terminalTargets";

// OpenCode lists files for an "@" word its prompt ends in, and the list takes the
// Enter meant to send. A space after the word shuts it.
export const shutFileList = (text: string) => (/(^|\s)@\S*$/.test(text) ? `${text} ` : text);

const runs = (terminalId: string, agent: string) =>
  Object.values(useTerminalTargets.getState().byProject).some((tabs) =>
    tabs.some((tab) => tab.id === terminalId && (tab.agent === agent || tab.chat?.provider === agent)),
  );

export const runsOpenCode = (terminalId: string): boolean => runs(terminalId, "opencode");
/** The agent a tab runs whose message box can be cleared for a message. */
export const boxedAgent = (terminalId: string): "claude" | "codex" | undefined =>
  (["claude", "codex"] as const).find((agent) => runs(terminalId, agent));
