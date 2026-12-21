// Captured from Claude Code 2.1.353 in an 80×45 pane (2026-12-21): a pick-many
// question of 33 findings, its rule, tabs and first lines folded away.
const findings = Array.from({ length: 33 }, (_, i) => `  │ ${i + 1}. Finding ${i + 1} about the checkout.`);

export const CLAUDE_ASK_FOLDED = [
  ...findings,
  "  │",
  "  │ Which parts should I fix?",
  "  ❯ 1. [✔] Payment",
  "           It loses orders",
  "    2. [ ] Cart",
  "           Slow on phones",
  "    3. [ ] Type something else",
  "       Submit",
  " ↑ 6 more lines",
  "  ↑/↓ to navigate · space to toggle · esc to cancel",
];

// The same one in a pane tall enough for it.
export const CLAUDE_ASK_UNFOLDED = [
  "⏺ Reading the checkout.",
  "",
  "────────────────────────────────────────────────────────────────────────────────",
  "  Ask · Audit",
  "",
  "  │ I went through the whole checkout:",
  "  │",
  ...CLAUDE_ASK_FOLDED.filter((row) => !row.includes("↑ 6")),
];

// A sub-agent's new file, whole.
export const CLAUDE_LONG_FILE = [
  "────────────────────────────────────────────────────────────────────────────────",
  " Create file · from the general-purpose agent",
  " src/prices.js",
  "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌",
  ...Array.from({ length: 70 }, (_, i) => `  ${String(i + 1).padStart(2)} export const item${i + 1} = ${i + 1};`),
  "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌",
  " Do you want to create prices.js?",
  " ❯ 1. Yes",
  "   2. Yes, and switch to accept edits (auto-approve file edits and common file",
  "      commands) for this session (shift+tab)",
  "   3. No",
  "",
  " tab to amend · esc to cancel",
];
