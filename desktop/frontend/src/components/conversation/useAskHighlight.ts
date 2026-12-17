import { useEffect, type RefObject } from "react";
import type { AgentDialog } from "../../agentDialog";

/** Keeps the answer the arrow keys move to in view, in a card that scrolls. */
export function useAskHighlight(card: RefObject<HTMLElement | null>, dialog: AgentDialog | null): void {
  const on = dialog?.options.find((option) => option.selected)?.key;
  useEffect(() => {
    if (on === undefined || !card.current?.contains(document.activeElement)) return;
    card.current.querySelector("[data-highlighted]")?.scrollIntoView({ block: "nearest" });
  }, [card, on]);
}
