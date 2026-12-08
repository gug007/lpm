// Captured from Claude Code 2.1.339 in an 80-column pane (2026-12-08): the first of
// two questions, before any answer.
export const CLAUDE_ASK_FIRST = [
  "────────────────────────────────────────────────────────────────────────────────",
  "  Ask  Roast   Add-ons   Submit",
  "",
  "  Which roast?",
  "  ❯ 1. Light",
  "       Brighter, more acidic, fruit-forward flavour",
  "    2. Medium",
  "       Balanced sweetness and body",
  "    3. Dark",
  "       Bold, smoky, with caramel and bittersweet notes",
  "    4. Type something else",
  "",
  "  ↑/↓ to navigate · ←/→ to switch · Enter to select · Esc to cancel",
];

// The same form on its second question, pick-many: one box ticked, the text box
// holding an answer of its own, and the highlight on the way on.
export const CLAUDE_ASK_MANY = [
  "────────────────────────────────────────────────────────────────────────────────",
  "  Ask  Roast ✔   Add-ons ✔   Submit",
  "",
  "  Which add-ons?",
  "    1. [✔] Milk",
  "           Add milk to the cup",
  "    2. [ ] Sugar",
  "           Add sugar to the cup",
  "    3. [✔] oat",
  "  ❯    Next",
  "",
  "  ↑/↓ to navigate · Enter to confirm · Esc to cancel",
];

// Its last step, the answers to review before Submit.
export const CLAUDE_ASK_REVIEW = [
  "────────────────────────────────────────────────────────────────────────────────",
  "  Ask  Opening hours   Add-ons ✔   Submit",
  "",
  "  Opening hours:  Not answered",
  "  Add-ons:        Milk, oat",
  "",
  "  ❯ 1. Submit answers",
  "    2. Cancel",
  "",
  "  ↑/↓ to navigate · ←/→ to switch · Enter to select · Esc to cancel",
];

// A question on its own, laid out the same way, answered in the text box with more
// than fits on a row.
export const CLAUDE_ASK_ONE = [
  "────────────────────────────────────────────────────────────────────────────────",
  "  Ask · Brew method",
  "",
  "  Which brew method should the cafe use for the morning rush?",
  "    1. Drip",
  "       Brews a large batch",
  "    2. Espresso",
  "       Made to order",
  "  ❯ 3. cold brew concentrate that we make the evening before and then dilute",
  "       in the morning for speed",
  "",
  "  ↑/↓ to navigate · Enter to submit · ctrl+g to edit in Vim · Esc to cancel",
];
