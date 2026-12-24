// Codex 0.180 at 80 columns: over its question, the command waiting to run, and
// in option 2 a label broken at a space, at the edge and a column short of it.
export const CODEX_PUBLISH = [
  "• Three products. Now the publish step.",
  "",
  "    ▸ Running npm publish --access public --tag next",
  "",
  "",
  "  Would you like to run the following command?",
  "",
  "  Environment: local",
  "",
  "  Reason: Publish the storefront package?",
  "",
  "  $ npm publish --access public --tag next",
  "",
  "",
  "› 1. Yes, proceed (y)",
  "  2. Yes, and don't ask again for commands that start with `npm publish --access",
  "     public --tag next` (p)",
  "  3. No, and tell Codex what to do differently (esc)",
  "",
  "  Press enter to confirm or esc to cancel",
];

export const CODEX_TOUCH = [
  "› ask to write",
  "",
  "",
  "    ▸ Running touch approved.txt",
  "",
  "",
  "  Would you like to run the following command?",
  "",
  "  Environment: local",
  "",
  "  Reason: Create approved.txt for the release?",
  "",
  "  $ touch approved.txt",
  "",
  "",
  "› 1. Yes, proceed (y)",
  "  2. Yes, and don't ask again for commands that start with `touch approved.txt`",
  "     (p)",
  "  3. No, and tell Codex what to do differently (esc)",
  "",
  "  Press enter to confirm or esc to cancel",
];

// A word too long for a row, cut in two at the edge.
export const CODEX_LONG_WORD = [
  "  Would you like to run the following command?",
  "",
  "› 1. Yes, proceed (y)",
  "  2. Yes, always run /work/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "     aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "  3. No, and tell Codex what to do differently (esc)",
];
