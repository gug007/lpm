import type { ToolItem } from "../../conversation/types";
import { useConversationState, useFold } from "./conversationScope";

export interface CardFold {
  open: boolean;
  onToggle: () => void;
}

// While the list over the composer shows these agents, their card in the chat
// would only repeat it, so the card shuts down to its heading, which opens it.
// Undefined once that list is gone: the card shows all it holds.
export function useListedFold(items: ToolItem[]): CardFold | undefined {
  const listed = useConversationState((state) => items.some((item) => state.listed?.has(item.id)));
  const [open, onToggle] = useFold(`listed:${items[0]?.id}`);
  return listed ? { open, onToggle } : undefined;
}
