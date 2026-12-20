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

// Captured from Claude Code 2.1.348 in a 128-column pane (2026-12-16): a question of
// several paragraphs, with code and a list.
export const CLAUDE_ASK_LINES = [
  "────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────",
  "  Ask · Totals",
  "",
  "  │ I looked at how the totals are worked out, and there are a few things that do not add up, so here is the part of the code",
  "  │ that I think is wrong and what I would do about it:",
  "  │",
  "  │ ```js",
  "  │ function total(cart) {",
  "  │   for (const line of cart) {",
  "  │     sum += line.price;",
  "  │   }",
  "  │   return sum;",
  "  │ }",
  "  │ ```",
  "  │",
  "  │ 1. Round once, at the very end, so that the price on the page always matches the price on the receipt and the card",
  "  │ 2. Leave it",
  "  │",
  "  │ Which one do you want?",
  "  ❯ 1. Round once",
  "       At the end",
  "    2. Leave it",
  "       As now",
  "    3. Type something else",
  "",
  "  ↑/↓ to navigate · enter to select · esc to cancel",
];

// Captured from Claude Code 2.1.353 in an 80-column pane (2026-12-19): answers
// whose descriptions start with a numbered step, indented past the options'
// own numbers.
export const CLAUDE_ASK_NUMBERED = [
  "────────────────────────────────────────────────────────────────────────────────",
  "  Ask · Deploy",
  "",
  "  How should we deploy the storefront?",
  "  ❯ 1. Blue-green",
  "       1. Deploy to green 2. Switch traffic",
  "    2. Canary",
  "       2. Send 5% of traffic first",
  "    3. Rolling",
  "       Replace pods one at a time",
  "    4. Type something else",
  "",
  "  ↑/↓ to navigate · enter to select · esc to cancel",
];

// Captured from Claude Code 2.1.353 (2026-12-20): four questions under
// twelve-character headers, whose ticks push Submit onto a row of its own.
export const CLAUDE_ASK_WRAPPED = [
  "────────────────────────────────────────────────────────────────────────────────",
  "  Ask  Database eng ✔   Hosting prov ✔   Payment prov ✔   Analytics to ",
  "   Submit",
  "",
  "  Which payment provider?",
  "    1. Stripe",
  "       Cards",
  "  ❯ 2. Adyen ✔",
  "       Enterprise",
  "    3. Type something else",
  "",
  "  ↑/↓ to navigate · ←/→ to switch · enter to select · esc to cancel",
];

export const CLAUDE_ASK_WRAPPED_REVIEW = [
  "────────────────────────────────────────────────────────────────────────────────",
  "  Ask  Database eng ✔   Hosting prov ✔   Payment prov ✔   Analytics to ✔",
  "   Submit ",
  "",
  "  Database eng:  MySQL",
  "  Hosting prov:  Fly",
  "  Payment prov:  Adyen",
  "  Analytics to:  Plausible",
  "       ",
  "  ❯ 1. Submit answers",
  "    2. Cancel",
  "",
  "  ↑/↓ to navigate · ←/→ to switch · enter to select · esc to cancel",
];

// The same form in a 39-column pane, its tabs over three rows.
export const CLAUDE_ASK_WRAPPED_NARROW = [
  "───────────────────────────────────────",
  "  Ask  Database eng   Hosting prov",
  "   Payment prov   Analytics to",
  "   Submit",
  "",
  "  Which database engine?",
  "  ❯ 1. Postgres",
  "       Relational",
  "    2. MySQL",
  "       Relational too",
  "    3. Type something else",
  "",
  "  enter to select · esc to cancel",
];

// Two questions under one header (2.1.353, 2026-12-20), the second on screen.
export const CLAUDE_ASK_SAME_HEADER = [
  "────────────────────────────────────────────────────────────────────────────────",
  "  Ask  Choice ✔   Choice   Submit",
  "",
  "  Which bundler?",
  "  ❯ 1. Vite",
  "       Fast",
  "    2. Webpack",
  "       Classic",
  "    3. Type something else",
  "",
  "  ↑/↓ to navigate · ←/→ to switch · enter to select · esc to cancel",
];
