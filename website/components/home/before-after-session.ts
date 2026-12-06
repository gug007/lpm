import { gap, line, s, type Line } from "@/components/terminal-line";

// auth-service's Claude Code run as its own terminal paints it: the session the
// After picture shows as a conversation, after "run the tests" came back green.
// Its words are the demo's, so the two pictures tell the same story.
//
// Colours are Claude Code's default dark theme.
const TEXT = "text-[#d4d4d4]";
const BRIGHT = "text-[#f2f2f2]";
const BOLD = "font-semibold text-[#f2f2f2]";
const INACTIVE = "text-[#999999]";
const COUNT = "font-semibold text-[#999999]";
const SUCCESS = "text-[#4eba65]";
const RULE_TONE = "text-[#5c5c5c]";
const CARET = "text-[#9a9a9a] [animation:pd-blink_1.05s_steps(1)_infinite]";

// The input box's rules span the terminal; the window clips them.
const RULE = "─".repeat(120);

export const CLAUDE_SESSION: Line[] = [
  gap(s("⏺ ", BRIGHT), s("Pulled the duplicated branches in ", TEXT), s("internal/", BRIGHT)),
  line(s("  into one helper — 53 lines lighter,", TEXT)),
  line(s("  behaviour unchanged.", TEXT)),
  gap(s("✻ Mulled for 11s", INACTIVE)),
  {
    spans: [s("❯ ", INACTIVE), s("run the tests", BRIGHT)],
    gap: true,
    band: "-mx-[0.75em] bg-[#373737] px-[0.75em]",
  },
  gap(s("⏺ ", SUCCESS), s("Bash", BOLD), s("(go test ./...)", TEXT)),
  line(s("  ⎿  ", INACTIVE), s("ok — ", INACTIVE), s("3", COUNT), s(" packages", INACTIVE)),
  gap(s("⏺ ", BRIGHT), s("All green across internal/auth,", TEXT)),
  line(s("  internal/db, and internal/api.", TEXT)),
  gap(s("✻ Ruminated for 2s", INACTIVE)),
  gap(s(RULE, RULE_TONE)),
  line(s("❯ ", INACTIVE), s("▌", CARET)),
  line(s(RULE, RULE_TONE)),
];

/** Where the phone's smaller window starts: the test run and its answer. */
export const PHONE_FROM = 5;
