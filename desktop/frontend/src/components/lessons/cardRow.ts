import type { MouseEvent } from "react";

export const CARD_ROW =
  "rounded-lg text-left transition-colors hover:bg-[var(--bg-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-violet)]/40";

// Clicks on a footer card leave the prompt being typed with the focus.
export const keepFocus = (e: MouseEvent) => e.preventDefault();
