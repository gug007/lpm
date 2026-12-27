import { create } from "zustand";
import type { AgentLimit } from "../agentLimit";

/** What is known of the problem an agent's turn stopped on, past its status. */
export interface AgentProblem {
  /** What the agent said went wrong; null when it doesn't say, absent until
   *  its conversation has been read. */
  text?: string | null;
  /** Set when a plan's limit is what stopped it. */
  limit?: AgentLimit;
}

interface AgentProblemsState {
  byTerminal: Record<string, AgentProblem>;
  note: (terminalId: string, news: AgentProblem) => void;
  drop: (terminalId: string) => void;
}

const sameLimit = (a: AgentLimit | undefined, b: AgentLimit | undefined) =>
  a?.headline === b?.headline && a?.resetsAt === b?.resetsAt;

/** The problems agents are stopped on now, by terminal (AgentProblemReader). */
export const useAgentProblems = create<AgentProblemsState>((set) => ({
  byTerminal: {},

  note: (terminalId, news) =>
    set((s) => {
      const was = s.byTerminal[terminalId];
      const next = { ...was, ...news };
      if (was && was.text === next.text && sameLimit(was.limit, next.limit)) return s;
      return { byTerminal: { ...s.byTerminal, [terminalId]: next } };
    }),

  drop: (terminalId) =>
    set((s) => {
      if (!(terminalId in s.byTerminal)) return s;
      const { [terminalId]: _gone, ...byTerminal } = s.byTerminal;
      return { byTerminal };
    }),
}));
