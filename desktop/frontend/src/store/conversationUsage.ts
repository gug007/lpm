import { create } from "zustand";
import type { ConversationUsage } from "../conversation/types";

export interface TerminalUsage {
  usage: ConversationUsage;
  provider: "claude" | "codex";
  projectName: string;
  terminalId: string;
}

// How full each agent tab's session is, as its Conversation view last read it,
// for the context meter by the composer, which isn't inside the view. Keyed by
// the tab's lasting id, which the composer and the view both know it by.
interface ConversationUsageStore {
  byTab: Record<string, TerminalUsage>;
}

export const useConversationUsageStore = create<ConversationUsageStore>(() => ({ byTab: {} }));

export function setConversationUsage(tab: string, read: TerminalUsage | null): void {
  useConversationUsageStore.setState((state) => {
    const known = state.byTab[tab];
    if (!read) {
      if (!known) return state;
      const { [tab]: _gone, ...rest } = state.byTab;
      return { byTab: rest };
    }
    if (known && JSON.stringify(known) === JSON.stringify(read)) return state;
    return { byTab: { ...state.byTab, [tab]: read } };
  });
}

export function useConversationUsage(tab: string): TerminalUsage | undefined {
  return useConversationUsageStore((state) => state.byTab[tab]);
}
