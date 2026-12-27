import { useEffect, useState } from "react";
import type { ConversationItem } from "../../conversation/types";

/** Takes the reader to an entry, as soon as the list has it. */
export function useShowOnceLoaded(items: ConversationItem[], showItem: (id: string) => void): (id: string) => void {
  const [sought, setSought] = useState<string | null>(null);
  useEffect(() => {
    if (sought === null || !items.some((item) => item.id === sought)) return;
    setSought(null);
    showItem(sought);
  }, [sought, items, showItem]);
  return setSought;
}
