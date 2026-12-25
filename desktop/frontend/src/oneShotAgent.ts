import { AGENT_FLAGS, takesValue } from "./agentFlags";
import { findAICLI } from "./slashCommands";
import type { AICLI } from "./types";

const ONE_SHOT_FLAGS: Partial<Record<AICLI, string[]>> = {
  claude: ["-p", "--print"],
  gemini: ["-p", "--prompt"],
};

const QUOTED_RE = /'[^']*'|"(?:[^"\\]|\\.)*"/g;

// Whether `cmd` runs its agent for one answer and exits (`claude -p`,
// `codex exec`), so there is never an input to type a prompt into.
export function isOneShotAgent(cmd: string): boolean {
  const found = findAICLI(cmd);
  if (!found) return false;
  const args = cmd.slice(found.end).replace(QUOTED_RE, "''").split(/[;&|\n]/)[0].split(/\s+/).filter(Boolean);
  if (ONE_SHOT_FLAGS[found.cli]?.some((flag) => args.includes(flag))) return true;
  // A flag's value may spell a subcommand (`codex -p review` picks a profile).
  const first = args.find((arg, i) => !arg.startsWith("-") && !(i > 0 && takesValue(found.cli, args[i - 1])));
  return first !== undefined && AGENT_FLAGS[found.cli].promptWords.includes(first);
}
