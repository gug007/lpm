import { create } from "zustand";

// Each agent tab's list of the agents Claude sent off: the agent whose own
// chat it shows, and whether the list is folded to one line. Keyed by the
// terminal, so the composer, which isn't inside the chat, can write to the
// agent open and Esc can take the chat back to main.
export interface OpenAgent {
  id: string;
  name: string;
  /** Still at work, so a message can reach it. */
  working: boolean;
}

interface AgentTrayState {
  open: Record<string, OpenAgent>;
  folded: Record<string, true>;
}

const useAgentTrayStore = create<AgentTrayState>(() => ({ open: {}, folded: {} }));

const same = (a: OpenAgent | undefined, b: OpenAgent | null) =>
  a === undefined ? b === null : b !== null && a.id === b.id && a.name === b.name && a.working === b.working;

export function setOpenAgent(terminalId: string, agent: OpenAgent | null): void {
  useAgentTrayStore.setState((state) => {
    if (same(state.open[terminalId], agent)) return state;
    const { [terminalId]: _gone, ...rest } = state.open;
    return { open: agent ? { ...rest, [terminalId]: agent } : rest };
  });
}

export function useOpenAgent(terminalId: string): OpenAgent | undefined {
  return useAgentTrayStore((state) => state.open[terminalId]);
}

export function setTrayFolded(terminalId: string, folded: boolean): void {
  useAgentTrayStore.setState((state) => {
    if (!!state.folded[terminalId] === folded) return state;
    const { [terminalId]: _gone, ...rest } = state.folded;
    return { folded: folded ? { ...rest, [terminalId]: true } : rest };
  });
}

export function useTrayFolded(terminalId: string): boolean {
  return useAgentTrayStore((state) => !!state.folded[terminalId]);
}
