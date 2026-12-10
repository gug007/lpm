import { useEffect } from "react";
import { create } from "zustand";

// Terminals a Claude tab moved to another account runs in, until Claude reports
// on one: before then it can be asking something before it starts, such as
// whether to copy over a session the other account started, and the chat reads
// that off the screen. Only these, so an idle chat never watches its screen.
interface ClaudeStartingState {
  terminals: Record<string, true>;
  begin: (terminalId: string) => void;
  end: (terminalId: string) => void;
}

export const useClaudeStarting = create<ClaudeStartingState>((set) => ({
  terminals: {},
  begin: (terminalId) =>
    set((s) => (s.terminals[terminalId] ? s : { terminals: { ...s.terminals, [terminalId]: true } })),
  end: (terminalId) =>
    set((s) => {
      if (!s.terminals[terminalId]) return s;
      const { [terminalId]: _, ...rest } = s.terminals;
      return { terminals: rest };
    }),
}));

/** Whether a chat reads what Claude asks before it starts on `terminalId`: moved
 *  there, and nothing `reported` on it yet, which ends the watch. */
export function useClaudeStartingAsk(terminalId: string, reported: boolean): boolean {
  const starting = useClaudeStarting((s) => !!s.terminals[terminalId]);
  useEffect(() => {
    if (reported) useClaudeStarting.getState().end(terminalId);
  }, [reported, terminalId]);
  return starting && !reported;
}
