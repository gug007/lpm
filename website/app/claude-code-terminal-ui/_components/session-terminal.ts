import { gap, line, s, type Line } from "@/components/terminal-line";
import type { ChatAgent } from "./session-chat";

// Two turns of saas-app as each CLI paints them in its default dark theme: the
// same work the chat pane shows, so the two windows tell one story.
const TEXT = "text-[#d4d4d4]";
const BRIGHT = "text-[#f2f2f2]";
const BOLD = "font-semibold text-[#f2f2f2]";
const DIM = "text-[#999999]";
const DIM_BOLD = "font-semibold text-[#999999]";
const OK = "text-[#4eba65]";
const RED = "text-[#e5534b]";
const RULE = "text-[#5c5c5c]";
const CLAUDE_CODE = "text-[#b1b9f9]";
const CODEX_CODE = "text-[#56b6c2]";
const ADDED = "text-[#d4d4d4] bg-[rgba(46,160,67,0.24)]";
const REMOVED = "text-[#d4d4d4] bg-[rgba(248,81,73,0.22)]";
const CARET = "text-[#9a9a9a] [animation:pd-blink_1.05s_steps(1)_infinite]";

const band = (color: string) => `-mx-3.5 px-3.5 ${color}`;
const CLAUDE_BAND = band("bg-[#373737]");
const CODEX_BAND = band("bg-[#262626]");

// Rules span the terminal; the pane clips them.
const RULE_LINE = "─".repeat(240);

const prompt =
  (marker: string, tone: string) =>
  (text: string): Line => ({ spans: [s(`${marker} `, DIM), s(text, BRIGHT)], gap: true, band: tone });
const claudePrompt = prompt("❯", CLAUDE_BAND);
const codexPrompt = prompt("›", CODEX_BAND);

const claudeTool = (name: string, arg: string) => gap(s("⏺ ", OK), s(name, BOLD), s(`(${arg})`, TEXT));
const claudeResult = (...spans: ReturnType<typeof s>[]) => line(s("  ⎿  ", DIM), ...spans);
const plural = (n: number, word: string) => [s(`${n}`, DIM_BOLD), s(` ${word}${n === 1 ? "" : "s"}`, DIM)];
const claudeUpdated = (path: string, added: number, removed: number) =>
  claudeResult(
    s("Updated ", DIM),
    s(path, DIM_BOLD),
    s(" with ", DIM),
    ...plural(added, "addition"),
    s(" and ", DIM),
    ...plural(removed, "removal"),
  );
const codexStep = (verb: string, ...rest: ReturnType<typeof s>[]) => gap(s("• ", OK), s(verb, BOLD), ...rest);
const codexCounts = (added: number, removed: number) => [
  s("(", DIM),
  s(`+${added}`, OK),
  s(" ", DIM),
  s(`-${removed}`, RED),
  s(")", DIM),
];

const CLAUDE: Line[] = [
  claudePrompt("add rate limiting to the login route, then run the tests"),
  claudeTool("Read", "src/routes/auth.ts"),
  claudeResult(s("Read ", DIM), s("142", DIM_BOLD), s(" lines (ctrl+o to expand)", DIM)),
  claudeTool("Write", "src/middleware/rateLimit.ts"),
  claudeResult(s("Wrote ", DIM), s("24", DIM_BOLD), s(" lines to ", DIM), s("src/middleware/rateLimit.ts", DIM_BOLD)),
  claudeTool("Update", "src/routes/auth.ts"),
  claudeUpdated("src/routes/auth.ts", 9, 1),
  line(s("     13 ", DIM), s('+ import { rateLimit } from "../middleware/rateLimit";', ADDED)),
  line(s("     41 ", DIM), s('- router.post("/login", async (req, res) => {', REMOVED)),
  line(s("     41 ", DIM), s('+ router.post("/login", loginLimit, async (req, res) => {', ADDED)),
  claudeTool("Bash", "npm test -- auth"),
  claudeResult(s("PASS src/routes/auth.test.ts", DIM)),
  line(s("     … +36 lines (ctrl+o to expand)", DIM)),
  gap(s("⏺ ", BRIGHT), s("Login is now capped at ", TEXT), s("5 tries a minute", BOLD), s(" per IP. All 14 auth tests pass.", TEXT)),
  gap(s("✻ Worked for 1m 48s", DIM)),
  claudePrompt("make the limit configurable"),
  claudeTool("Read", "src/config.ts"),
  claudeResult(s("Read ", DIM), s("58", DIM_BOLD), s(" lines (ctrl+o to expand)", DIM)),
  claudeTool("Update", "src/config.ts"),
  claudeUpdated("src/config.ts", 6, 1),
  line(s("     … +11 lines (ctrl+o to expand)", DIM)),
  claudeTool("Update", "src/middleware/rateLimit.ts"),
  claudeUpdated("src/middleware/rateLimit.ts", 3, 2),
  claudeTool("Bash", "npm test"),
  claudeResult(s("Tests:       16 passed, 16 total", DIM)),
  line(s("     … +40 lines (ctrl+o to expand)", DIM)),
  gap(s("⏺ ", BRIGHT), s("The limit now comes from config, with the old values as defaults:", TEXT)),
  line(s("  - ", TEXT), s("LOGIN_RATE_LIMIT", CLAUDE_CODE), s(" tries per window, default ", TEXT), s("5", BOLD)),
  line(s("  - ", TEXT), s("LOGIN_RATE_WINDOW_MS", CLAUDE_CODE), s(" window length, default ", TEXT), s("60000", BOLD)),
  gap(s("  All 16 auth tests pass, including two new ones for the config.", TEXT)),
  gap(s("✻ Worked for 52s", DIM)),
  gap(s(RULE_LINE, RULE)),
  line(s("❯ ", DIM), s("▌", CARET)),
  line(s(RULE_LINE, RULE)),
  line(s("  ⏵⏵ accept edits on ", CLAUDE_CODE), s("(shift+tab to cycle)", DIM)),
];

const CODEX: Line[] = [
  codexPrompt("add rate limiting to the login route, then run the tests"),
  gap(s("• ", DIM), s("Explored", BOLD)),
  line(s("  └ ", DIM), s("Read ", CODEX_CODE), s("auth.ts", TEXT)),
  codexStep("Added ", s("src/middleware/rateLimit.ts ", TEXT), ...codexCounts(24, 0)),
  codexStep("Edited ", s("src/routes/auth.ts ", TEXT), ...codexCounts(9, 1)),
  line(s("   13 ", DIM), s('+import { rateLimit } from "../middleware/rateLimit";', OK)),
  line(s("   41 ", DIM), s('-router.post("/login", async (req, res) => {', RED)),
  line(s("   41 ", DIM), s('+router.post("/login", loginLimit, async (req, res) => {', OK)),
  codexStep("Ran ", s("npm test -- auth", TEXT)),
  line(s("  └ ", DIM), s("Tests:       14 passed, 14 total", DIM)),
  line(s("    … +36 lines", DIM)),
  gap(s(`─ Worked for 1m 52s ${RULE_LINE}`, RULE)),
  gap(s("• ", DIM), s("Login is now capped at 5 tries a minute per IP. All 14 auth tests pass.", TEXT)),
  codexPrompt("use express-rate-limit instead of our own middleware"),
  gap(s("• ", DIM), s("Explored", BOLD)),
  line(s("  └ ", DIM), s("Read ", CODEX_CODE), s("rateLimit.ts", TEXT)),
  codexStep("Ran ", s("npm install express-rate-limit", TEXT)),
  line(s("  └ ", DIM), s("added 1 package in 2s", DIM)),
  codexStep("Edited ", s("src/middleware/rateLimit.ts ", TEXT), ...codexCounts(6, 18)),
  line(s("    … +22 lines", DIM)),
  codexStep("Ran ", s("npm test -- auth", TEXT)),
  line(s("  └ ", DIM), s("Tests:       14 passed, 14 total", DIM)),
  gap(s(`─ Worked for 41s ${RULE_LINE}`, RULE)),
  gap(s("• ", DIM), s("Switched to express-rate-limit and removed our own middleware:", TEXT)),
  line(s("  - ", TEXT), s("express-rate-limit", CODEX_CODE), s(" handles the login route now, still ", TEXT), s("5 tries a minute per IP", BOLD)),
  line(s("  - ", TEXT), s("rateLimit.ts", CODEX_CODE), s(" is down to the config, ", TEXT), s("18 lines lighter", BOLD)),
  gap(s("  All 14 auth tests pass.", TEXT)),
  { spans: [s("› ", DIM), s("▌", CARET)], gap: true, band: CODEX_BAND },
  line(s("  100% context left · ? for shortcuts", DIM)),
];

export const TERMINAL_LINES: Record<ChatAgent, Line[]> = { claude: CLAUDE, codex: CODEX };
