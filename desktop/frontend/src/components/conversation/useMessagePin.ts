import { Pin } from "lucide-react";
import type { EntryAction } from "./ConversationEntryActions";
import type { ConversationMenuItem } from "./ConversationMenu";
import { useConversationScope, useConversationState, type PinnableMessage } from "./conversationScope";

export interface MessagePin {
  pinned: boolean;
  /** Goes up each time a pin leads here, for the moment it's tinted; 0 otherwise. */
  arrived: number;
  /** Absent where the message can't be pinned. */
  item?: ConversationMenuItem;
  action?: EntryAction;
}

// Whether a message is pinned, and how it is from its menu and its buttons. A
// reply written in pieces is pinned by any of them: one pinned while it was
// being written is now its `lead`.
export function useMessagePin(message: Partial<PinnableMessage>, lead?: readonly string[]): MessagePin {
  const { pin } = useConversationScope();
  const { id, at, text = "" } = message;
  const ids = id === undefined ? [] : [id, ...(lead ?? [])];
  const held = useConversationState((state) => ids.find((id) => state.pinned?.has(id)));
  const arrived = useConversationState((state) =>
    state.arrived && ids.includes(state.arrived.id) ? state.arrived.n : 0,
  );
  const pinned = held !== undefined;
  if (!pin || id === undefined) return { pinned, arrived };
  const label = pinned ? "Unpin" : "Pin";
  const onClick = () => pin({ id: held ?? id, at, text });
  return { pinned, arrived, item: { label, onClick }, action: { label, icon: Pin, onClick, on: pinned } };
}
