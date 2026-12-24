import { findAICLI } from "./slashCommands";
import type { AICLI } from "./types";

const ONE_SHOT_FLAGS: Partial<Record<AICLI, string[]>> = {
  claude: ["-p", "--print"],
  gemini: ["-p", "--prompt"],
};

// The flags take a value, which may spell a subcommand (`codex -p review` picks
// a profile).
const ONE_SHOT_SUBCOMMANDS: Partial<Record<AICLI, { names: string[]; valueFlags: string[] }>> = {
  codex: {
    names: ["exec", "e", "review"],
    valueFlags: [
      "-c", "--config", "-m", "--model", "-p", "--profile", "-s", "--sandbox", "-a",
      "--ask-for-approval", "-C", "--cd", "-i", "--image", "--add-dir", "--enable", "--disable",
    ],
  },
  opencode: {
    names: ["run"],
    valueFlags: ["-m", "--model", "-s", "--session", "--prompt", "--agent", "--port", "--hostname", "--log-level"],
  },
};

const QUOTED_RE = /'[^']*'|"(?:[^"\\]|\\.)*"/g;

// Whether `cmd` runs its agent for one answer and exits (`claude -p`,
// `codex exec`), so there is never an input to type a prompt into.
export function isOneShotAgent(cmd: string): boolean {
  const found = findAICLI(cmd);
  if (!found) return false;
  const args = cmd.slice(found.end).replace(QUOTED_RE, "''").split(/[;&|\n]/)[0].split(/\s+/).filter(Boolean);
  if (ONE_SHOT_FLAGS[found.cli]?.some((flag) => args.includes(flag))) return true;
  const sub = ONE_SHOT_SUBCOMMANDS[found.cli];
  if (!sub) return false;
  const first = args.find((arg, i) => !arg.startsWith("-") && !sub.valueFlags.includes(args[i - 1]));
  return first !== undefined && sub.names.includes(first);
}
