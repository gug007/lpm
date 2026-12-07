// Captured from Claude Code 2.1.337 (2026-12-07): dialogs whose question, what
// it is about, or its answers' titles take more than one row.

// A sub-agent's fetch: its prompt ends in "?" too (88 columns).
export const CLAUDE_FETCH_FROM_AGENT = [
  "────────────────────────────────────────────────────────────────────────────────────────",
  " Fetch · from the web-fetch agent                    ctrl+x r to report unwanted prompt",
  " Claude wants to fetch content from example.com",
  "",
  "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌",
  " url: https://example.com/",
  " prompt: What is the exact text of the page heading?",
  "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌",
  "",
  " Rule WebFetch from project local settings says to ask.",
  " /permissions to update rules",
  "",
  " Do you want to allow Claude to fetch this content?",
  " ❯ 1. Yes",
  "   2. Yes, and don't ask again for example.com",
  "   3. No, and tell Claude what to do differently (esc)",
];

// A file name too long to share the question's first row (80 columns).
export const CLAUDE_CREATE_LONG_NAME = [
  "────────────────────────────────────────────────────────────────────────────────",
  " Create file",
  " docs/notes-about-the-quarterly-shopping-cart-totals-and-rounding-rules-v2.md",
  "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌",
  "  1 hello",
  "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌",
  " Do you want to create",
  " notes-about-the-quarterly-shopping-cart-totals-and-rounding-rules-v2.md?",
  " ❯ 1. Yes",
  "   2. Yes, and switch to accept edits (auto-approve file edits and common file",
  "      commands) for this session (shift+tab)",
  "   3. No",
  "",
  " Esc to cancel · Tab to amend · ctrl+x r to report unwanted prompt",
];

// An MCP tool: its description sits beside a gutter (80 columns).
export const CLAUDE_MCP_TOOL = [
  "────────────────────────────────────────────────────────────────────────────────",
  " Tool use",
  " asker — Ask Color Tool: (MCP)",
  "",
  " About the asker — Ask Color Tool:",
  " │ Ask the user for their favourite colour.",
  "",
  " Do you want to proceed?",
  " ❯ 1. Yes",
  "   2. Yes, and don't ask again for asker — Ask Color commands in ~/.lpm…",
  "   3. No",
  "",
  " Esc to cancel · Tab to amend · ctrl+x r to report unwanted prompt",
];

// An edit asked before its call was in the transcript: the diff is all there is (80 columns).
export const CLAUDE_EDIT_DIFF = [
  "────────────────────────────────────────────────────────────────────────────────",
  " Edit file",
  " src/cart.js",
  "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌",
  "  1  export function total(items) {",
  "  2    let sum = 0;",
  "  3 -  for (const item of items) sum += item.price * item.qty;",
  "  4 -  return sum;",
  "  3 +  for (const item of items) {",
  "  4 +    if (item.qty === 0) continue;",
  "  5 +    sum += item.price * item.qty;",
  "  6 +  }",
  "  7 +  return Math.round(sum * 100) / 100;",
  "  8  }",
  "  9",
  " 10  export function addItem(cart, item) {",
  "╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌",
  " Do you want to make this edit to cart.js?",
  " ❯ 1. Yes",
  "   2. Yes, and switch to accept edits (auto-approve file edits and common file",
  "      commands) for this session (shift+tab)",
  "   3. No",
  "",
  " Esc to cancel · Tab to amend · ctrl+x r to report unwanted prompt",
];

// Answers whose titles run near the right edge, each described under it (88 columns).
export const CLAUDE_ASK_LONG_TITLES = [
  "────────────────────────────────────────────────────────────────────────────────────────",
  " ☐ Корзина",
  "",
  "Где хранить корзину покупателя?",
  "",
  "❯ 1. В localStorage браузера на устройстве самого покупателя без участия сервера",
  "     Корзина переживёт перезагрузку страницы, но не появится на другом устройстве",
  "     покупателя",
  "  2. В базе данных на сервере, привязанной к учётной записи покупателя",
  "     Работает на всех устройствах, но гостям без входа корзина недоступна вовсе",
  "  3. В cookie с подписью сервера, которую браузер отправляет с каждым запросом",
  "     Реализуется быстро, но cookie ограничена 4 КБ, и большая корзина в неё не влезет",
  "  4. Type something.",
  "────────────────────────────────────────────────────────────────────────────────────────",
  "  5. Chat about this",
  "",
  "Enter to select · ↑/↓ to navigate · Esc to cancel",
];
