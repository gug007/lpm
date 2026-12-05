import { create } from "zustand";

// The agent tabs whose newest reply ends on a question to the reader, as their
// Conversation view last read it, so the composer, which isn't inside the view,
// can say it takes the answer. Keyed by the tab's lasting id.
const useConversationAskedStore = create<Record<string, true>>(() => ({}));

export function setConversationAsked(tab: string, asked: boolean): void {
  useConversationAskedStore.setState((state) => {
    if (!!state[tab] === asked) return state;
    if (asked) return { ...state, [tab]: true };
    const { [tab]: _gone, ...rest } = state;
    return rest;
  }, true);
}

export function useConversationAsked(tab: string): boolean {
  return useConversationAskedStore((state) => !!state[tab]);
}
