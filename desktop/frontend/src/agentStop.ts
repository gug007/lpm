import { sendTerminalInput } from "./terminal-io";

// The key Claude Code and Codex both stop on.
const ESC = "\x1b";

export function stopAgent(terminalId: string) {
  void sendTerminalInput(terminalId, ESC).catch(() => {});
}

// From the composer: over the chat one Esc stops the agent; over the terminal
// the first Esc moves to it and the second reaches the agent.
export const stopKeys = (inChat: boolean) => (inChat ? "Esc" : "Esc Esc");
