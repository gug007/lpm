// Captured from Claude Code 2.1.336 in a 100-column tmux pane (2026-12-04): the first of
// three questions, answered with option 2, its preview beside the options and a note.
export const CLAUDE_FORM_PREVIEW = [
  "────────────────────────────────────────────────────────────────────────────────────────────────────",
  "←  ☒ Layout  ☒ Channels  ☒ Retention  ✔ Submit  →",
  "",
  "Where should the channel list go?",
  "",
  "  1. Left sidebar                 ┌──────────────────────────────────────────┐",
  "❯ 2. Tabs along the top ✔         │ [#gen] [#dev] [#random]                  │",
  "  3. Behind a menu                │                                          │",
  "                                  │  messages...                             │",
  "                                  └──────────────────────────────────────────┘",
  "",
  "                                  Notes: keep it compact",
  "",
  "────────────────────────────────────────────────────────────────────────────────────────────────────",
  "  Chat about this",
  "",
  "Enter to select · ↑/↓ to navigate · n to add notes · Tab to switch questions · Esc to cancel"
];

// The same form on its third question, answered with option 2.
export const CLAUDE_FORM_ANSWERED = [
  "────────────────────────────────────────────────────────────────────────────────────────────────────",
  "←  ☒ Layout  ☒ Channels  ☒ Retention  ✔ Submit  →",
  "",
  "How long do we keep messages?",
  "",
  "  1. 30 days",
  "     Messages are deleted after a month; least storage, least history.",
  "❯ 2. 1 year ✔",
  "     A year of searchable history before messages are removed.",
  "  3. Forever",
  "     Never delete messages; full history, growing storage costs.",
  "  4. Type something.",
  "────────────────────────────────────────────────────────────────────────────────────────────────────",
  "  5. Chat about this",
  "",
  "Enter to select · Tab/Arrow keys to navigate · Esc to cancel"
];

// The same form on its last step, the answers to review before Submit.
export const CLAUDE_FORM_REVIEW = [
  "────────────────────────────────────────────────────────────────────────────────────────────────────",
  "←  ☒ Layout  ☒ Channels  ☒ Retention  ✔ Submit  →",
  "",
  "Review your answers",
  "",
  " ● Where should the channel list go?",
  "   → Tabs along the top",
  " ● Which channels come first?",
  "   → Busiest",
  " ● How long do we keep messages?",
  "   → 1 year",
  "",
  "❯ 1. Submit answers",
  "  2. Cancel"
];

// Captured from Claude Code 2.1.336 in a 100-column tmux pane (2026-12-04): the second
// of three questions, pick-many, before any answer.
export const CLAUDE_FORM_MANY = [
  "────────────────────────────────────────────────────────────────────────────────────────────────────",
  "←  ☐ Layout  ☐ Channels  ☐ Retention  ✔ Submit  →",
  "",
  "Which channels come first?",
  "",
  "❯ 1. [ ] Busiest",
  "         Sort by recent activity so the most active channels sit at the top.",
  "  2. [ ] Alphabetical",
  "         Sort by name for a stable, predictable order.",
  "  3. [ ] Type something",
  "     Next",
  "────────────────────────────────────────────────────────────────────────────────────────────────────",
  "  4. Chat about this",
  "",
  "Enter to select · Tab/Arrow keys to navigate · Esc to cancel"
];
