import { useCallback, useRef } from "react";
import { sendTerminalInput } from "../terminal-io";

// The key Claude Code and Codex both stop on.
const ESC = "\x1b";

export const ESC_ESC_MS = 800;

export function stopAgent(terminalId: string) {
  void sendTerminalInput(terminalId, ESC).catch(() => {});
}

// Esc Esc in a composer whose terminal is covered by its chat: there's no
// terminal for the first Esc to move to, so it waits for a second one close
// behind, which stops a working agent as Stop does.
export function useEscEscStop(terminalId: string) {
  const last = useRef(-Infinity);
  return useCallback(
    (working: boolean) => {
      const now = performance.now();
      if (now - last.current >= ESC_ESC_MS) {
        last.current = now;
        return;
      }
      last.current = -Infinity;
      if (working) stopAgent(terminalId);
    },
    [terminalId],
  );
}
