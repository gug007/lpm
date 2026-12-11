import { line, s, type Line } from "@/components/terminal-line";

// Captured from Claude Code 2.1.345 in a 60-column tmux pane (2026-12-11), dark
// theme, colours as it painted them: the turn before a question, then its
// AskUserQuestion form waiting for an answer. Regenerate it from a new capture
// rather than editing it by hand, so the screen stays the CLI's own.
export const ASK_COLS = 60;

export const ASK_SCREEN: Line[] = [
  { spans: [s("❯ ", "text-[#999999]"), s("tighten the login rate limiter", "text-[#ffffff]")], band: "bg-[#373737]" },
  line(s(" ")),
  line(s("  "), s("Read ", "text-[#999999]"), s("1", "text-[#999999] font-bold"), s(" file ", "text-[#999999]")),
  line(s(" ")),
  line(s("⏺", "text-[#4eba65]"), s(" "), s("Update", "font-bold"), s("(src/auth/rateLimiter.ts)")),
  line(s("  ⎿  ", "text-[#999999]"), s("Added "), s("1", "font-bold"), s(" line, removed "), s("1", "font-bold"), s(" line")),
  line(s("     "), s(" 1 ", "opacity-50"), s(" "), s("import", "text-[#f92672]"), s(" { "), s("Request", "text-[#a6e22e]"), s(", "), s("Response", "text-[#a6e22e]"), s(", "), s("NextFunction", "text-[#a6e22e]"), s(" } "), s("f", "text-[#f92672]")),
  line(s("     "), s("   ", "opacity-50"), s(" "), s("rom", "text-[#f92672]"), s(" "), s("\"express\"", "text-[#e6db74]"), s(";")),
  line(s("     "), s(" 2 ", "opacity-50")),
  line(s("     "), s(" 3 ", "opacity-50"), s(" "), s("const", "text-[#66d9ef]"), s(" WINDOW_MS = "), s("15", "text-[#be84ff]"), s(" * "), s("60", "text-[#be84ff]"), s(" * "), s("1000", "text-[#be84ff]"), s(";")),
  line(s("     "), s(" 4 -", "text-[#dc5a5a] bg-[#3d0100]"), s("const MAX_ATTEMPTS = ", "text-[#f8f8f2] bg-[#3d0100]"), s("10", "text-[#f8f8f2] bg-[#5c0200]"), s(";                    ", "text-[#f8f8f2] bg-[#3d0100]")),
  line(s("     "), s(" 4 +", "text-[#50c850] bg-[#022800]"), s("const", "text-[#66d9ef] bg-[#022800]"), s(" MAX_ATTEMPTS = ", "text-[#f8f8f2] bg-[#022800]"), s("5", "text-[#be84ff] bg-[#044700]"), s(";                     ", "text-[#f8f8f2] bg-[#022800]")),
  line(s("     "), s(" 5 ", "opacity-50")),
  line(s("     "), s(" 6 ", "opacity-50"), s(" "), s("const", "text-[#66d9ef]"), s(" attempts = "), s("new", "text-[#f92672]"), s(" "), s("Map", "text-[#a6e22e]"), s("<"), s("string", "text-[#a6e22e]"), s(", { "), s("count", "text-[#a6e22e]"), s(": "), s("nu", "text-[#a6e22e]")),
  line(s("     "), s("   ", "opacity-50"), s(" "), s("mber", "text-[#a6e22e]"), s("; "), s("first", "text-[#a6e22e]"), s(": "), s("number", "text-[#a6e22e]"), s(" }>();")),
  line(s("     "), s(" 7 ", "opacity-50")),
  line(s(" ")),
  line(s("  "), s("Ran ", "text-[#999999]"), s("1", "text-[#999999] font-bold"), s(" shell command ", "text-[#999999]")),
  line(s(" ")),
  line(s("⏺", "text-[#ffffff]"), s(" The limiter now blocks after 5 attempts and resets on")),
  line(s("  success.")),
  line(s(" ")),
  line(s("────────────────────────────────────────────────────────────")),
  line(s("  "), s("Ask", "font-bold"), s(" · ", "text-[#999999]"), s("Ship it")),
  line(s(" ")),
  line(s("  Tests pass. How should I ship the rate limiter?")),
  line(s("  "), s("❯", "text-[#b1b9f9]"), s(" "), s("1.", "text-[#999999]"), s(" "), s("Commit and open a PR", "text-[#b1b9f9]")),
  line(s("       "), s("Push a branch and open a pull request for review.", "text-[#999999]")),
  line(s("    "), s("2.", "text-[#999999]"), s(" Commit only")),
  line(s("       "), s("Commit on this branch and leave it unpushed.", "text-[#999999]")),
  line(s("    "), s("3. Type something else", "text-[#999999]")),
  line(s(" ")),
  line(s("  "), s("↑/↓ to navigate · enter to select · esc to cancel", "text-[#999999]")),
];
