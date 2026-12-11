import { sendTerminalInput } from "./terminal-io";

// The key every agent stops on. OpenCode asks for it again before it does, and
// takes two sent as one for another key.
const ESC = "\x1b";
const AGAIN_MS = 200;

const press = (terminalId: string) => void sendTerminalInput(terminalId, ESC).catch(() => {});

export function stopAgent(terminalId: string, agent?: string) {
  press(terminalId);
  if (agent === "opencode") setTimeout(() => press(terminalId), AGAIN_MS);
}

// From the composer: over the chat one Esc stops the agent; over the terminal
// the first Esc moves to it and the second reaches the agent.
export const stopKeys = (inChat: boolean) => (inChat ? "Esc" : "Esc Esc");
