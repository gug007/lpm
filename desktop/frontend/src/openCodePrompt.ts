import { useTerminalTargets } from "./store/terminalTargets";

// OpenCode lists files for an "@" word its prompt ends in, and the list takes the
// Enter meant to send. A space after the word shuts it.
export const shutFileList = (text: string) => (/(^|\s)@\S*$/.test(text) ? `${text} ` : text);

export function runsOpenCode(terminalId: string): boolean {
  return Object.values(useTerminalTargets.getState().byProject).some((tabs) =>
    tabs.some((tab) => tab.id === terminalId && (tab.agent === "opencode" || tab.chat?.provider === "opencode")),
  );
}
