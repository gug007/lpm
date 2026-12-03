import { useLayoutEffect, useState, type ReactNode } from "react";
import { createStore } from "zustand/vanilla";
import { ConversationStateContext, type ConversationState } from "./conversationScope";

// Hands `value` to the rows below. A change reaches only the rows that read the
// part of it that changed, before the frame is painted.
export function ConversationStateProvider({ value, children }: { value: ConversationState; children: ReactNode }) {
  const [store] = useState(() => createStore<ConversationState>(() => value));
  useLayoutEffect(() => store.setState(value, true), [store, value]);
  return <ConversationStateContext.Provider value={store}>{children}</ConversationStateContext.Provider>;
}
