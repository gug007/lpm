import {
  CLAUDE_ULTRACODE_MODELS,
  ULTRACODE,
  switchableCLI,
  type ModelPick,
  type SwitchableCLI,
} from "./agentModelSwitch";
import { findAICLI } from "./slashCommands";
import { shellQuote } from "./terminal-io";
import { aiEfforts, type AICLI, type AIEffortOption } from "./types";

export const FLAG_VALUE = String.raw`(?:=|\s+)(?:"[^"]*"|'[^']*'|\S+)`;

// `claude --effort` refuses Ultracode, which is a setting of its own.
export const CLAUDE_ULTRACODE_FLAG = `--settings '{"ultracode":true}'`;
const claudeLevel = (v: string) => (v === ULTRACODE.value ? CLAUDE_ULTRACODE_FLAG : `--effort ${v}`);

// Each CLI's own spelling of the model and level flags: how to find one
// already on the command (it is replaced, not left to fight the new one) and
// how to write it.
const FLAGS: Record<SwitchableCLI, Record<keyof ModelPick, { existing: RegExp; write: (v: string) => string }>> = {
  claude: {
    model: { existing: new RegExp(String.raw`\s--model${FLAG_VALUE}`, "g"), write: (v) => `--model ${v}` },
    effort: { existing: new RegExp(String.raw`\s--effort${FLAG_VALUE}`, "g"), write: claudeLevel },
  },
  codex: {
    model: { existing: new RegExp(String.raw`\s(?:-m|--model)${FLAG_VALUE}`, "g"), write: (v) => `-m ${v}` },
    effort: {
      existing: /\s(?:-c|--config)\s+(?:"model_reasoning_effort=[^"]*"|'model_reasoning_effort=[^']*'|model_reasoning_effort=\S*)/g,
      write: (v) => `-c model_reasoning_effort=${v}`,
    },
  },
};

// `cmd` with the Claude Code or Codex it launches pinned to `pick`, as
// session-only flags right after the CLI's name, so nothing in the user's agent
// config changes. An empty half leaves that flag as it was; any other command,
// or no pick, comes back unchanged.
export function pinLaunchCommand(cmd: string, pick: ModelPick | undefined): string {
  const found = findAICLI(cmd);
  const cli = switchableCLI(found?.cli);
  if (!found || !cli || !pick) return cmd;
  const added: string[] = [];
  let rest = cmd.slice(found.end);
  for (const half of ["model", "effort"] as const) {
    if (!pick[half]) continue;
    const flag = FLAGS[cli][half];
    rest = rest.replace(flag.existing, "");
    // Quoted when the shell would read it otherwise, as zsh does `opus[1m]`.
    added.push(flag.write(shellQuote(pick[half])));
  }
  return added.length ? `${cmd.slice(0, found.end)} ${added.join(" ")}${rest}` : cmd;
}

/** `cmd` without the level it starts Claude at, leaving that to Claude. */
export function unpinClaudeLevel(cmd: string): string {
  const found = findAICLI(cmd);
  return found?.cli === "claude" ? cmd.slice(0, found.end) + cmd.slice(found.end).replace(FLAGS.claude.effort.existing, "") : cmd;
}

/** The levels an agent can be started at, "" being its own default. An unpinned
 *  Claude model is taken for one that has Ultracode, as nearly every default does. */
export function launchEfforts(cli: AICLI, model: string): AIEffortOption[] {
  const levels = aiEfforts(cli, model);
  return cli === "claude" && (!model || CLAUDE_ULTRACODE_MODELS.has(model)) ? [...levels, ULTRACODE] : levels;
}
