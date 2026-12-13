// A card's own small buttons.
export const CARD_BUTTON_CLASS =
  "rounded outline-none transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:ring-1 focus-visible:ring-[var(--text-muted)]";

// Shown only while the card is hovered or the control has focus. Its room stays
// taken while it's hidden, so nothing moves when it shows.
export const ON_CARD_HOVER_CLASS = "opacity-0 focus-visible:opacity-100 group-hover/card:opacity-100";
