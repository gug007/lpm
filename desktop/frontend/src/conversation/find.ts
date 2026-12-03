import { create } from "zustand";

// ⌘F on a tab showing its conversation finds in the conversation, not in the
// terminal under it: the shortcut asks here, the tab's view answers.
interface FindRequests {
  asked: Record<string, number>;
  ask: (terminalId: string) => void;
}

export const useConversationFindRequests = create<FindRequests>((set) => ({
  asked: {},
  ask: (terminalId) => set((s) => ({ asked: { ...s.asked, [terminalId]: (s.asked[terminalId] ?? 0) + 1 } })),
}));
