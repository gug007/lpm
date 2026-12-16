import { findAICLI } from "./slashCommands";

// The permission mode a tab starts its agent in, as its transcripts name it.
export type LaunchMode = "plan" | "acceptEdits";

const VALUE = String.raw`(?:=|\s+)(?:"[^"]*"|'[^']*'|\S+)`;

// Each CLI's own flag for it, and what it replaces: a mode already on the
// command, and the switch that skips every question, which the pick overrules.
// Rust offers a mode only where the CLI lists it (agent_launch_modes.rs).
const FLAGS: Record<string, { existing: RegExp; write: Record<LaunchMode, string> }> = {
  claude: {
    existing: new RegExp(String.raw`\s(?:--permission-mode${VALUE}|--dangerously-skip-permissions(?=\s|$))`, "g"),
    write: { plan: "--permission-mode plan", acceptEdits: "--permission-mode acceptEdits" },
  },
  gemini: {
    existing: new RegExp(String.raw`\s(?:--approval-mode${VALUE}|(?:--yolo|-y)(?=\s|$))`, "g"),
    write: { plan: "--approval-mode plan", acceptEdits: "--approval-mode auto_edit" },
  },
};

export function launchMode(value: string | undefined): LaunchMode | undefined {
  return value === "plan" || value === "acceptEdits" ? value : undefined;
}

// `cmd` with the agent it launches starting in `mode`, for this tab only. No
// mode, or an agent without a flag for one, leaves it as it was.
export function pinLaunchMode(cmd: string, mode: LaunchMode | undefined): string {
  const found = findAICLI(cmd);
  const flag = found && FLAGS[found.cli];
  if (!found || !flag || !mode) return cmd;
  return `${cmd.slice(0, found.end)} ${flag.write[mode]}${cmd.slice(found.end).replace(flag.existing, "")}`;
}
